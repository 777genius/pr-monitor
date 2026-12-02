import type {
  RepositoryBoardPullRequest,
  RepositoryBoardShippingRun,
  RepositoryBoardSnapshot,
} from "../models/repository-board.js";
import type { Pr, Span } from "./upstream/src/model.js";
import { selectShippingRun } from "./shipping-evidence.js";
import { shippingSpans } from "./shipping-span.js";
import { projectRunSpan } from "./repository-board-span.js";
import { outcome } from "./workflow-timing.js";
import { hasText } from "./upstream/src/lib/text.js";

type ShippingSelection = NonNullable<ReturnType<typeof selectShippingRun>>;
type ShippingRun = RepositoryBoardShippingRun["run"];
interface ShippingProjection {
  readonly selected: RepositoryBoardShippingRun;
  readonly prior: readonly ShippingRun[];
}

function runKey(repositoryId: string, run: ShippingRun): string {
  return JSON.stringify([repositoryId, run.workflowId, run.id, run.attempt, run.headSha]);
}

function historicalRuns(
  source: RepositoryBoardPullRequest,
  selection: ShippingSelection,
): ShippingRun[] {
  const selected = selection.selected.run;
  const previous = source.ci?.stale === true ? [] : (source.ci?.runs ?? []);
  const olderAttempts = previous.filter(
    (run) =>
      run.repositoryId === selected.repositoryId &&
      run.headRepositoryId === selected.headRepositoryId &&
      run.id === selected.id &&
      run.workflowId === selected.workflowId &&
      run.headSha === selected.headSha &&
      Number.isSafeInteger(run.attempt) &&
      run.attempt > 0 &&
      run.attempt < selected.attempt,
  );
  const prior = [...selection.superseded.map((item) => item.run), ...olderAttempts];
  return [...new Map(prior.map((run) => [runKey(selected.repositoryId!, run), run])).values()];
}

function projectSpans(
  pr: Pr,
  selection: ShippingProjection,
  board: RepositoryBoardSnapshot,
): Span[] {
  const superseded = new Set(selection.prior.map((run) => run.url));
  const spans = new Map<string, Span>();
  for (const span of pr.spans) {
    if (hasText(span.id)) {
      spans.set(
        span.id,
        hasText(span.url) && superseded.has(span.url) ? { ...span, current: false } : span,
      );
    }
  }
  const extra = [
    ...selection.prior.flatMap((run) => {
      const span = projectRunSpan(run, board, { kind: "verify", current: false });
      return span ? [span] : [];
    }),
    ...shippingSpans(selection.selected, board),
  ];
  for (const span of extra) {
    if (hasText(span.id)) {
      spans.set(span.id, span);
    }
  }
  pr.spans = [...pr.spans.filter((span) => !hasText(span.id)), ...spans.values()].toSorted(
    (a, b) => Date.parse(a.start) - Date.parse(b.start),
  );
  return extra;
}

function projectReports(
  pr: Pr,
  selection: ShippingProjection,
  board: RepositoryBoardSnapshot,
): void {
  const run = selection.selected.run;
  const key = runKey(board.repositoryId, run);
  const retired = new Set(selection.prior.map((item) => runKey(board.repositoryId, item)));
  pr.workflowReports = [
    ...(pr.workflowReports ?? []).filter(
      (report) => report.key !== key && !retired.has(report.key),
    ),
    {
      key,
      kind: "verify",
      label: run.name,
      status: run.status,
      conclusion: run.conclusion,
      url: run.url,
    },
  ];
  if (pr.evidenceCoverage) {
    pr.evidenceCoverage.production = "partial";
  }
}

function projectDeploymentMarker(pr: Pr, spans: readonly Span[]): void {
  const deployed = spans.find(
    (span) =>
      span.current === true &&
      span.kind === "deploy" &&
      span.outcome === "success" &&
      hasText(span.end),
  );
  if (deployed && hasText(deployed.end)) {
    pr.markers = [
      ...pr.markers,
      {
        kind: "deployed" as const,
        at: deployed.end,
        label: "Deployment completed; live state is observed separately",
        ok: true,
      },
    ].toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at));
  }
}

/** Preserve the upstream shared-shipper model, replacing temporal guesses with admitted immutable relations. */
export function projectShipping(board: RepositoryBoardSnapshot, prs: Pr[]): void {
  const linked = new Map<string, Pr[]>();
  for (const source of board.pullRequests) {
    const pr = prs.find((item) => item.number === source.number);
    const selection = selectShippingRun(board, source);
    if (!pr || !selection) {
      continue;
    }
    const run = selection.selected.run;
    const result = outcome(run.status, run.conclusion);
    if (!result) {
      continue;
    }
    const key = runKey(board.repositoryId, run);
    pr.shippedBy = { runId: run.id, sha: run.headSha, url: run.url, withPrs: [], outcome: result };
    const group = linked.get(key) ?? [];
    group.push(pr);
    linked.set(key, group);
    const projection = { selected: selection.selected, prior: historicalRuns(source, selection) };
    projectReports(pr, projection, board);
    projectDeploymentMarker(pr, projectSpans(pr, projection, board));
  }
  for (const group of linked.values()) {
    for (const pr of group) {
      pr.shippedBy!.withPrs = group
        .filter((other) => other.number !== pr.number)
        .map((other) => other.number)
        .toSorted((a, b) => a - b);
    }
  }
}
