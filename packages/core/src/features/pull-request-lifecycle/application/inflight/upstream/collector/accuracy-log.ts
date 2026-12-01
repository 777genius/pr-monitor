import {
  ACCURACY_ALGORITHM,
  MAX_ESTIMATES,
  RECORD_EVERY_MS,
  SCORE_WINDOW_MS,
} from "./accuracy-types.js";
import type { Estimate, EstimateLog } from "./accuracy-types.js";

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const time = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= 0 &&
  value <= 8_640_000_000_000_000;
const text = (value: unknown, limit: number): value is string =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= limit &&
  !value.includes("\0") &&
  !value.includes("\r") &&
  !value.includes("\n");
const optionalText = (value: unknown, limit: number): value is string | null =>
  value === null || text(value, limit);

function timing(value: Record<string, unknown>) {
  if (
    !time(value.at) ||
    !time(value.effectiveAt) ||
    !time(value.displayedAt) ||
    !time(value.predicted)
  ) {
    return null;
  }
  if (
    value.at !== value.displayedAt ||
    value.effectiveAt > value.at ||
    value.predicted < value.effectiveAt
  ) {
    return null;
  }
  return {
    at: value.at,
    effectiveAt: value.effectiveAt,
    displayedAt: value.displayedAt,
    predicted: value.predicted,
  };
}

function estimate(value: unknown): Estimate | null {
  if (!object(value) || (value.kind !== "checks" && value.kind !== "live")) {
    return null;
  }
  if (!text(value.key, 4096) || !text(value.repositoryId, 512) || !text(value.generation, 128)) {
    return null;
  }
  if (!text(value.headSha, 64) || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(value.headSha)) {
    return null;
  }
  if (!optionalText(value.runKey, 2048) || !optionalText(value.target, 512)) {
    return null;
  }
  if (
    value.algorithm !== ACCURACY_ALGORITHM ||
    !Number.isSafeInteger(value.pr) ||
    Number(value.pr) <= 0
  ) {
    return null;
  }
  const times = timing(value);
  if (times === null) {
    return null;
  }
  if (
    (value.kind === "checks" && value.runKey === null) ||
    (value.kind === "live" && value.target === null)
  ) {
    return null;
  }
  return {
    kind: value.kind,
    key: value.key,
    repositoryId: value.repositoryId,
    headSha: value.headSha,
    generation: value.generation,
    algorithm: value.algorithm,
    runKey: value.runKey,
    target: value.target,
    pr: Number(value.pr),
    ...times,
  };
}

function scoredEstimate(value: unknown): (Estimate & { actual: number }) | null {
  const parsed = estimate(value);
  return parsed && object(value) && time(value.actual) && value.actual >= parsed.at
    ? { ...parsed, actual: value.actual }
    : null;
}

function samples(value: unknown): EstimateLog["sampled"] | null {
  if (!Array.isArray(value) || value.length > MAX_ESTIMATES) {
    return null;
  }
  const result: Array<{ key: string; at: number }> = [];
  for (const item of value) {
    if (!object(item) || !text(item.key, 4096) || !time(item.at)) {
      return null;
    }
    result.push({ key: item.key, at: item.at });
  }
  return result;
}

function entries<T extends Estimate>(
  value: unknown,
  parse: (entry: unknown) => T | null,
): T[] | null {
  if (!Array.isArray(value) || value.length > MAX_ESTIMATES) {
    return null;
  }
  const parsed: T[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    const entry = parse(item);
    if (!entry) {
      return null;
    }
    const identity = JSON.stringify([entry.key, entry.at]);
    if (!seen.has(identity)) {
      parsed.push(entry);
      seen.add(identity);
    }
  }
  return parsed;
}

/** Strict whitelist and bounds: no persisted provider body or transcript can be restored. */
export function parseLog(value: unknown, now: number): EstimateLog | null {
  if (!object(value) || value.version !== 1 || !time(value.lastWallAt) || !time(now)) {
    return null;
  }
  const open = entries(value.open, estimate);
  const scored = entries(value.scored, scoredEstimate);
  const sampled = samples(value.sampled);
  if (!open || !scored || !sampled) {
    return null;
  }
  const resolved = new Set(scored.map((entry) => JSON.stringify([entry.key, entry.at])));
  return {
    version: 1,
    lastWallAt: value.lastWallAt,
    open: open.filter(
      (entry) =>
        now - entry.at < SCORE_WINDOW_MS && !resolved.has(JSON.stringify([entry.key, entry.at])),
    ),
    scored: scored.filter((entry) => now - entry.actual < SCORE_WINDOW_MS),
    sampled: sampled.filter((entry) => now - entry.at < RECORD_EVERY_MS),
  };
}
