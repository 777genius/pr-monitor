import type { Lane, Outcome } from "../model.js";
import type { NodeStatus } from "./flow-types.js";

export function matchScore(name: string, bases: string[]): number {
  let best = 0;
  for (const base of bases) {
    if (name === base) {
      return 100;
    }
    if (name.startsWith(`${base} / `)) {
      best = Math.max(best, 96);
    } else if (name.startsWith(`${base} (`)) {
      best = Math.max(best, 88);
    }
  }
  return best;
}

export function rollup(jobs: Lane[]): NodeStatus {
  const has = (o: Outcome) => jobs.some((j) => j.outcome === o);
  if (!jobs.length) {
    return "pending";
  }
  if (has("failure")) {
    return "failure";
  }
  if (has("running")) {
    return "running";
  }
  if (has("queued")) {
    return "queued";
  }
  if (jobs.every((j) => j.outcome === "cancelled")) {
    return "cancelled";
  }
  return "success";
}
