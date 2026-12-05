import type { RepositoryBoardSnapshot } from "../models/repository-board.js";
import type { Span, StageMedians } from "./upstream/src/model.js";
import type {
  StageHistoryCohort,
  StageHistoryEvidence,
} from "./upstream/src/lib/history-evidence.js";
import { historicalSpans } from "./history-run-projection.js";
import { hasText } from "./upstream/src/lib/text.js";

const HISTORY_WINDOW_MS = 7 * 24 * 60 * 60_000;
const HISTORY_TTL_MS = 60 * 60_000;
const emptyStages = (): StageMedians => ({ checks: 0, queue: 0, verify: 0, deploy: 0 });

/** Original floor-index quantile; an empty cohort is represented separately, never as a measured zero. */
function quantile(values: number[], q: number): number {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
}

function cohortFor(span: Span): string {
  return JSON.stringify([
    span.historyKey ?? JSON.stringify(["unverified-definition", span.id]),
    span.kind,
  ]);
}

function stageCohorts(spans: readonly Span[]): StageHistoryCohort[] {
  const grouped = new Map<string, Span[]>();
  for (const span of spans) {
    const key = cohortFor(span);
    const cohort = grouped.get(key) ?? [];
    cohort.push(span);
    grouped.set(key, cohort);
  }
  return [...grouped].map(([key, items]) => {
    const values = items.map((span) => (Date.parse(span.end!) - Date.parse(span.start)) / 1000);
    return {
      key,
      stage: items[0]!.kind as keyof StageMedians,
      definitionVerified: hasText(items[0]!.historyKey),
      sampleCount: values.length,
      medianSeconds: quantile(values, 0.5),
      p90Seconds: quantile(values, 0.9),
      executionIds: items.map((span) => span.id!),
    };
  });
}

function stageValues(
  cohorts: readonly StageHistoryCohort[],
  field: "medianSeconds" | "p90Seconds",
  stale: boolean,
): StageMedians {
  const result = emptyStages();
  if (stale) {
    return result;
  }
  for (const stage of Object.keys(result) as Array<keyof StageMedians>) {
    const compatible = cohorts.filter(
      (cohort) => cohort.stage === stage && cohort.definitionVerified,
    );
    // A global legacy field cannot represent unrelated workflows/revisions. Source spans use their exact cohort below.
    if (compatible.length === 1) {
      result[stage] = compatible[0]![field];
    }
  }
  return result;
}

function admittedHistory(board: RepositoryBoardSnapshot): boolean {
  const history = board.stageHistory;
  if (!history || history.repositoryId !== board.repositoryId) {
    return false;
  }
  const start = Date.parse(history.windowStart),
    end = Date.parse(history.windowEnd),
    at = Date.parse(history.observedAt);
  const wall = Date.parse(board.generatedAt);
  return (
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    Number.isFinite(at) &&
    Number.isFinite(wall) &&
    end - start === HISTORY_WINDOW_MS &&
    end <= wall &&
    at <= wall &&
    at >= end
  );
}

export function projectStageHistory(board: RepositoryBoardSnapshot) {
  const history = board.stageHistory;
  const valid = admittedHistory(board);
  const spans = valid && history ? historicalSpans(history, board.defaultBranch) : [];
  const cohorts = stageCohorts(spans);
  const stale =
    history?.stale === true ||
    (history
      ? Date.parse(board.generatedAt) - Date.parse(history.windowEnd) >= HISTORY_TTL_MS
      : false);
  const evidence: StageHistoryEvidence = {
    windowStart: valid && history ? history.windowStart : null,
    windowEnd: valid && history ? history.windowEnd : null,
    observedAt: valid && history ? history.observedAt : null,
    coverage: valid && history ? history.coverage : "unavailable",
    cohorts,
    stale,
  };
  return {
    spans,
    evidence,
    medians: stageValues(cohorts, "medianSeconds", stale),
    p90: stageValues(cohorts, "p90Seconds", stale),
  };
}

export function stageHistoryFor(
  span: Span,
  evidence: StageHistoryEvidence,
): StageHistoryCohort | undefined {
  if (evidence.stale || !hasText(span.historyKey)) {
    return undefined;
  }
  return evidence.cohorts.find(
    (cohort) => cohort.key === cohortFor(span) && cohort.definitionVerified,
  );
}
