import type { Pr, Span } from "./upstream/src/model.js";
import type { ForecastCalibration } from "./upstream/src/lib/history-evidence.js";
import { calibration, errorBand, samplesForSpans } from "./upstream/src/lib/backtest.js";
import { comparableSpanHistory, historyForSpan } from "./upstream/src/lib/history.js";
import { hasText } from "./upstream/src/lib/text.js";
import { stageHistoryFor, type projectStageHistory } from "./stage-history-projection.js";

function currentHistory(prs: readonly Pr[], stageSpans: readonly Span[], at: number): Span[] {
  const spans = new Map<string, Span>();
  for (const span of [...stageSpans, ...prs.flatMap((pr) => pr.spans)]) {
    if (!hasText(span.id)) {
      continue;
    }
    // Job durations and calibration remain in the thirty-hour window, independently from seven-day stage stats.
    if (
      hasText(span.end) &&
      (Date.parse(span.end) < at - 30 * 60 * 60_000 || Date.parse(span.end) > at)
    ) {
      continue;
    }
    spans.set(span.id, span);
  }
  return [...spans.values()];
}

function calibratedEvidence(
  span: Span,
  samples: ReturnType<typeof samplesForSpans>,
  at: string,
): ForecastCalibration {
  const kind = span.kind === "queue" ? "queue" : "checks";
  const comparable = samples.filter(
    (sample) =>
      hasText(span.historyKey) &&
      sample.cohortKey === span.historyKey &&
      sample.kind === kind &&
      sample.executionId !== span.id,
  );
  const factors = calibration(comparable);
  const count = comparable.filter((sample) => sample.estimated - sample.at > 60_000).length;
  return {
    cohortKey: span.historyKey ?? null,
    factor: factors[kind],
    sampleCount: count,
    errorBandSeconds: count > 0 ? errorBand(comparable, factors)[kind] : null,
    state: count === 0 ? "uncalibrated" : count < 10 ? "low-sample" : "calibrated",
    observedAt: at,
  };
}

export function applyHistory(prs: Pr[], stage: ReturnType<typeof projectStageHistory>, at: string) {
  const wall = Date.parse(at);
  const spans = currentHistory(prs, stage.spans, wall);
  const history = comparableSpanHistory(spans, wall);
  const replay = samplesForSpans(spans, [], {});
  const factors = { checks: 1, queue: 1 },
    bands = { checks: 0, queue: 0 };
  const selected = {
    checks: new Map<string, ForecastCalibration>(),
    queue: new Map<string, ForecastCalibration>(),
  };
  for (const pr of prs) {
    for (const span of pr.spans) {
      if (!hasText(span.end)) {
        span.jobHistory = historyForSpan(span, history);
      }
      const cohort = stageHistoryFor(span, stage.evidence);
      if (cohort) {
        span.stageHistory = cohort;
      }
      if (span.kind !== "checks" && span.kind !== "queue") {
        continue;
      }
      span.calibration = calibratedEvidence(span, replay, at);
      if (hasText(span.historyKey)) {
        selected[span.kind].set(span.historyKey, span.calibration);
      }
    }
  }
  for (const kind of ["checks", "queue"] as const) {
    if (selected[kind].size !== 1) {
      continue;
    }
    const evidence = [...selected[kind].values()][0]!;
    factors[kind] = evidence.factor;
    bands[kind] = evidence.errorBandSeconds ?? 0;
  }
  return { etaFactor: factors, etaBand: bands };
}
