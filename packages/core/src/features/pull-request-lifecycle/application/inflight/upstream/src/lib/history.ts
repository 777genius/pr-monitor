import type { Pr, Span } from "../model.js";

const WINDOW = 30 * 60 * 60_000;

/** Only complete green executions with proven comparable definitions contribute.
 * A run's completion time is the conservative evidence cutoff.
 */
export function comparableJobHistory(prs: readonly Pr[], at: number, excludedId?: string): Map<string, Record<string, number[]>> {
  const cohorts = new Map<string, Record<string, number[]>>();
  const seen = new Set<string>();
  for (const pr of prs) for (const span of pr.spans) {
    if (!span.id || span.id === excludedId || seen.has(span.id) || !span.historyKey ||
        span.trainingEligible !== true || span.outcome !== "success" || !span.end || !span.lanes?.length) continue;
    const end = Date.parse(span.end);
    if (!Number.isFinite(end) || end > at || end < at - WINDOW) continue;
    seen.add(span.id);
    const jobs = cohorts.get(span.historyKey) ?? Object.create(null) as Record<string, number[]>;
    cohorts.set(span.historyKey, jobs);
    const laneIds = new Set<string>();
    for (const lane of span.lanes) {
      if (!lane.id || laneIds.has(lane.id) || lane.outcome !== "success" || !lane.end) continue;
      laneIds.add(lane.id);
      const duration = (Date.parse(lane.end) - Date.parse(lane.start)) / 1000;
      if (!Number.isFinite(duration) || duration <= 0 || Date.parse(lane.end) > end) continue;
      const key = span.kind + ":" + lane.name;
      (jobs[key] ??= []).push(duration);
    }
  }
  for (const jobs of cohorts.values()) for (const durations of Object.values(jobs))
    durations.sort((a, b) => a - b);
  return cohorts;
}

export function historyForSpan(span: Span, cohorts: ReadonlyMap<string, Record<string, number[]>>): Record<string, number[]> {
  return span.historyKey ? cohorts.get(span.historyKey) ?? {} : {};
}
