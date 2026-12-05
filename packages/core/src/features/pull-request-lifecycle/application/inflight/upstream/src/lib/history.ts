import { hasText } from "./text.js";
import type { Pr, Span } from "../model.js";

const WINDOW = 30 * 60 * 60_000;

/** Only complete green executions with proven comparable definitions contribute.
 * A run's completion time is the conservative evidence cutoff.
 */
function eligibleSpan(
  span: Span,
  at: number,
  excludedId: string | undefined,
  seen: Set<string>,
): span is Span & { id: string; historyKey: string; end: string } {
  if (
    !hasText(span.id) ||
    span.id === excludedId ||
    seen.has(span.id) ||
    !hasText(span.historyKey) ||
    span.trainingEligible !== true ||
    span.outcome !== "success" ||
    !hasText(span.end) ||
    !((span.lanes?.length ?? 0) > 0)
  ) {
    return false;
  }
  const end = Date.parse(span.end);
  if (!Number.isFinite(end) || end > at || end < at - WINDOW) {
    return false;
  }
  return true;
}

function appendLaneHistory(span: Span, end: number, jobs: Record<string, number[]>): void {
  const laneIds = new Set<string>();
  for (const lane of span.lanes ?? []) {
    if (
      !hasText(lane.id) ||
      laneIds.has(lane.id) ||
      lane.outcome !== "success" ||
      !hasText(lane.end)
    ) {
      continue;
    }
    laneIds.add(lane.id);
    const duration = (Date.parse(lane.end) - Date.parse(lane.start)) / 1000;
    if (!Number.isFinite(duration) || duration <= 0 || Date.parse(lane.end) > end) {
      continue;
    }
    const key = span.kind + ":" + lane.name;
    (jobs[key] ??= []).push(duration);
  }
}

export function comparableJobHistory(
  prs: readonly Pr[],
  at: number,
  excludedId?: string,
): Map<string, Record<string, number[]>> {
  return comparableSpanHistory(
    prs.flatMap((pr) => pr.spans),
    at,
    excludedId,
  );
}

export function comparableSpanHistory(
  spans: readonly Span[],
  at: number,
  excludedId?: string,
): Map<string, Record<string, number[]>> {
  const cohorts = new Map<string, Record<string, number[]>>();
  const seen = new Set<string>();
  for (const span of spans) {
    if (!eligibleSpan(span, at, excludedId, seen)) {
      continue;
    }
    const end = Date.parse(span.end);
    seen.add(span.id);
    const jobs = cohorts.get(span.historyKey) ?? (Object.create(null) as Record<string, number[]>);
    cohorts.set(span.historyKey, jobs);
    appendLaneHistory(span, end, jobs);
  }
  for (const jobs of cohorts.values()) {
    for (const [name, durations] of Object.entries(jobs)) {
      jobs[name] = durations.toSorted((a, b) => a - b);
    }
  }
  return cohorts;
}

export function historyForSpan(
  span: Span,
  cohorts: ReadonlyMap<string, Record<string, number[]>>,
): Record<string, number[]> {
  return hasText(span.historyKey) ? (cohorts.get(span.historyKey) ?? {}) : {};
}
