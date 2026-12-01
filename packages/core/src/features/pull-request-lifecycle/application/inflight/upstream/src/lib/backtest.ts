import { hasText } from "./text.js";
import type { Snapshot, Span, StageKind, WorkflowJob } from "../model.js";
import { buildFlow, estimateEnd } from "./flow.js";
import { comparableSpanHistory, historyForSpan } from "./history.js";

export const BACKTEST_CUTS = [0.25, 0.5, 0.75];
export type CalibratedStage = Extract<StageKind, "checks" | "queue">;
export const CALIBRATED_STAGES: CalibratedStage[] = ["checks", "queue"];

/** A finished run as it looked at `at`: later jobs not yet started, running ones not yet finished. */
export function asOf(span: Span, at: number): Span {
  const lanes = (span.lanes ?? []).flatMap((l) =>
    Date.parse(l.start) <= at
      ? [
          hasText(l.end) && Date.parse(l.end) <= at
            ? l
            : { ...l, end: null, outcome: "running" as const },
        ]
      : [],
  );
  return { ...span, end: null, outcome: "running", lanes };
}

export interface Sample {
  kind: CalibratedStage;
  cut: number;
  at: number;
  estimated: number;
  actual: number;
  executionId?: string;
  cohortKey?: string;
}

/** The job history without this run's own jobs, so a replay is judged only on what was known about other runs. */
function withoutRun(durations: Record<string, number[]>, span: Span): Record<string, number[]> {
  const out = { ...durations };
  for (const l of span.lanes ?? []) {
    if (l.outcome !== "success" || !hasText(l.end)) {
      continue;
    }
    const key = `${span.kind}:${l.name}`;
    const own = Math.round((Date.parse(l.end) - Date.parse(l.start)) / 1000);
    const list = out[key];
    const i = list?.indexOf(own) ?? -1;
    if (list && i >= 0) {
      out[key] = list.toSpliced(i, 1);
    }
  }
  return out;
}

/** Every finished green run replayed at each cut, with what the engine would have said and what happened. */
export function samples(snap: Pick<Snapshot, "prs" | "workflow" | "jobDurations">): Sample[] {
  return samplesForSpans(
    snap.prs.flatMap((pr) => pr.spans),
    snap.workflow,
    snap.jobDurations,
  );
}

export function samplesForSpans(
  spans: readonly Span[],
  workflow: WorkflowJob[],
  jobDurations: Record<string, number[]>,
): Sample[] {
  const out: Sample[] = [];
  for (const s of spans) {
    if (
      !CALIBRATED_STAGES.includes(s.kind as CalibratedStage) ||
      s.outcome !== "success" ||
      !hasText(s.end) ||
      !((s.lanes?.length ?? 0) > 0)
    ) {
      continue;
    }
    const start = Date.parse(s.start);
    const end = Date.parse(s.end);
    if (
      s.historyKey !== undefined &&
      (!hasText(s.historyKey) || !hasText(s.id) || !(s.trainingEligible === true))
    ) {
      continue;
    }
    const legacyHistory = s.historyKey === undefined ? withoutRun(jobDurations, s) : {};
    for (const cut of BACKTEST_CUTS) {
      const at = start + (end - start) * cut;
      const replay = asOf(s, at);
      if (s.historyKey !== undefined) {
        replay.skipped = []; // A final skip list was not necessarily known at the cut.
        replay.jobHistory = historyForSpan(s, comparableSpanHistory(spans, at, s.id));
      }
      const estimated = estimateEnd(buildFlow(replay, workflow, legacyHistory, at), at).end;
      out.push({
        kind: s.kind as CalibratedStage,
        cut,
        at,
        estimated,
        actual: end,
        ...(hasText(s.id) && hasText(s.historyKey)
          ? { executionId: s.id, cohortKey: s.historyKey }
          : {}),
      });
    }
  }
  return out;
}

/** The factor that makes "time left" unbiased: median of actual over estimated remaining time, per stage. */
export function calibration(all: Sample[]): Record<CalibratedStage, number> {
  const factor = (kind: CalibratedStage) => {
    const ratios = all
      .flatMap((s) =>
        s.kind === kind && s.estimated - s.at > 60_000
          ? [(s.actual - s.at) / (s.estimated - s.at)]
          : [],
      )
      .toSorted((a, b) => a - b);
    return ratios[Math.floor(ratios.length / 2)] ?? 1;
  };
  return { checks: factor("checks"), queue: factor("queue") };
}

/** After calibration, the error nine runs in ten stayed within, so an ETA can say how sure it is. */
export function errorBand(
  all: Sample[],
  k: Record<CalibratedStage, number>,
): Record<CalibratedStage, number> {
  const band = (kind: CalibratedStage) => {
    const abs = all
      .flatMap((s) =>
        s.kind === kind ? [Math.abs(s.at + (s.estimated - s.at) * k[kind] - s.actual) / 1000] : [],
      )
      .toSorted((a, b) => a - b);
    return abs[Math.floor(abs.length * 0.9)] ?? 0;
  };
  return { checks: band("checks"), queue: band("queue") };
}
