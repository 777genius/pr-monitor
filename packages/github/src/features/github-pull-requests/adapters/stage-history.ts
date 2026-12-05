import { SourceFailure } from "./errors.js";
import type { RepositoryBoardStageHistory } from "@pr-monitor/core";
import { historyPolicy } from "./stage-history-policy.js";
import { readHistoryPage } from "./stage-history-inventory.js";
import { readHistoryRun } from "./stage-history-runs.js";
import { timestamp } from "./validation.js";
import {
  HISTORY_SLICE_CALLS,
  HISTORY_TTL_MS,
  HISTORY_WINDOW_MS,
  type StageHistoryCache,
  type StageHistoryRead,
  type HistorySlice,
} from "./stage-history-types.js";

function cacheFor(
  input: StageHistoryRead,
  previous: StageHistoryCache | undefined,
): StageHistoryCache {
  const end = timestamp(input.now());
  const at = Date.parse(end);
  const key = JSON.stringify([input.board.repositoryId, input.board.defaultBranch, input.policy]);
  if (
    previous?.key === key &&
    previous.restored !== true &&
    Date.parse(previous.windowEnd) <= at &&
    at - Date.parse(previous.windowEnd) < HISTORY_TTL_MS
  ) {
    return {
      ...previous,
      pending: [...previous.pending],
      runs: [...previous.runs],
      seen: new Set(previous.seen),
    };
  }
  return {
    key,
    windowStart: new Date(at - HISTORY_WINDOW_MS).toISOString(),
    windowEnd: end,
    observedAt: end,
    nextPage: 1,
    expectedTotal: null,
    pending: [],
    runs: [],
    seen: new Set(),
    pushes: 0,
    coverage: "partial",
    truncated: false,
  };
}

async function readSlice(slice: HistorySlice): Promise<void> {
  const { cache } = slice;
  while (slice.remaining >= 4 && (cache.pending.length > 0 || cache.nextPage !== null)) {
    if (cache.pending.length === 0) {
      await readHistoryPage(slice);
      throwHistoryFailure(slice);
    }
    if (slice.remaining < 4) {
      break;
    }
    const candidate = cache.pending.shift();
    if (!candidate) {
      continue;
    }
    const run = await readHistoryRun(candidate, slice);
    throwHistoryFailure(slice);
    if (run) {
      const existing = cache.runs.findIndex(
        (item) => item.id === run.id && item.attempt === run.attempt,
      );
      if (existing < 0) {
        cache.runs.push(run);
      } else {
        cache.runs[existing] = run;
      }
    }
  }
}

export async function readStageHistory(
  input: StageHistoryRead,
  previous: StageHistoryCache | undefined,
) {
  const policy = historyPolicy(input.policy);
  const admitted = { ...input, policy };
  const cache = cacheFor(admitted, previous);
  const slice: HistorySlice = {
    input: admitted,
    cache,
    remaining: HISTORY_SLICE_CALLS,
    issues: [],
  };
  await readSlice(slice);
  input.signal?.throwIfAborted();
  throwHistoryFailure(slice);
  if (slice.remaining < HISTORY_SLICE_CALLS && cache.restored !== true) {
    cache.observedAt = timestamp(input.now());
  }
  cache.coverage =
    cache.runs.length === 0 && slice.issues.length > 0
      ? "unavailable"
      : cache.truncated || cache.pending.length > 0 || cache.nextPage !== null
        ? "partial"
        : "complete";
  const selected =
    previous?.restored === true &&
    previous.key === cache.key &&
    cache.runs.length === 0 &&
    slice.issues.length > 0
      ? {
          ...previous,
          runs: previous.runs.filter(
            (run) =>
              Date.parse(run.createdAt) >= Date.parse(timestamp(input.now())) - HISTORY_WINDOW_MS,
          ),
          coverage: "partial" as const,
        }
      : cache;
  const evidence: RepositoryBoardStageHistory = {
    repositoryId: input.board.repositoryId,
    windowStart: selected.windowStart,
    windowEnd: selected.windowEnd,
    observedAt: selected.observedAt,
    coverage: selected.coverage,
    policy,
    runs: [...selected.runs],
    ...(selected.restored === true ? { stale: true } : {}),
  };
  return { evidence, cache: selected, issues: slice.issues };
}

function throwHistoryFailure(slice: HistorySlice): void {
  for (const issue of slice.issues) {
    if (
      issue.code === "unauthorized" ||
      issue.code === "forbidden" ||
      issue.code === "rate_limited" ||
      issue.code === "aborted"
    ) {
      throw new SourceFailure({ kind: issue.code, message: issue.message, retryAt: issue.retryAt });
    }
  }
}
