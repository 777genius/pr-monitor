import type {
  GitHubHistoryCheckpoint,
  GitHubHistoryPending,
  GitHubHistoryRelation,
  GitHubHistoryScope,
  GitHubHistoryTerminal,
} from "./history-port.js";
import {
  GITHUB_HISTORY_MAX_AGE_MS,
  GITHUB_HISTORY_MAX_BYTES,
  GITHUB_HISTORY_MAX_POLICY_KEY_LENGTH,
} from "./history-port.js";
import {
  historyArray,
  historyObject,
  historySha,
  historyText,
  historyTime,
  pendingIdentity,
  terminalEnd,
  terminalRun,
} from "./history-validation.js";
import { InvalidResponse, integer, timestamp } from "./validation.js";

export const BOARD_HISTORY_WINDOW_MS = 30 * 60 * 60_000;
const relationKeys = [
  "pullRequestNodeId",
  "pullRequestNumber",
  "headRepositoryId",
  "targetSha",
  "kind",
  "observedAt",
  "run",
];
const checkpointKeys = [
  "version",
  "repositoryId",
  "policyKey",
  "savedAt",
  "terminal",
  "pending",
  "stageHistory",
];

function boundedJson(value: unknown): void {
  const stack = [{ value, depth: 0 }];
  const seen = new Set<object>();
  let nodes = 0;
  let characters = 0;
  while (stack.length) {
    const item = stack.pop()!;
    if (++nodes > 40_000 || item.depth > 16) {
      throw new InvalidResponse();
    }
    if (typeof item.value === "string") {
      characters += item.value.length;
    } else if (typeof item.value === "number" && !Number.isFinite(item.value)) {
      throw new InvalidResponse();
    } else if (item.value !== null && typeof item.value === "object") {
      if (seen.has(item.value)) {
        throw new InvalidResponse();
      }
      seen.add(item.value);
      const children: unknown[] = Object.values(item.value);
      if (children.length > 1000) {
        throw new InvalidResponse();
      }
      stack.push(...children.map((child) => ({ value: child, depth: item.depth + 1 })));
    }
    if (characters > GITHUB_HISTORY_MAX_BYTES) {
      throw new InvalidResponse();
    }
  }
  if (new TextEncoder().encode(JSON.stringify(value)).length > GITHUB_HISTORY_MAX_BYTES) {
    throw new InvalidResponse();
  }
}

function relation(row: Record<string, unknown>): GitHubHistoryRelation {
  if (row.kind !== "checks" && row.kind !== "queue" && row.kind !== "verify") {
    throw new InvalidResponse();
  }
  return {
    pullRequestNodeId: historyText(row.pullRequestNodeId),
    pullRequestNumber: integer(row.pullRequestNumber),
    headRepositoryId: historyText(row.headRepositoryId),
    targetSha: historySha(row.targetSha),
    kind: row.kind,
  };
}

function verifyRelation(item: GitHubHistoryTerminal | GitHubHistoryPending): void {
  const { run } = item;
  const expected =
    item.kind === "checks" ? "pull_request" : item.kind === "queue" ? "merge_group" : "push";
  if (
    item.targetSha !== run.headSha ||
    item.headRepositoryId !== run.headRepositoryId ||
    run.event !== expected ||
    (item.kind !== "checks" && run.headRepositoryId !== run.repositoryId)
  ) {
    throw new InvalidResponse();
  }
}

function terminal(value: unknown, repositoryId: string, end: number): GitHubHistoryTerminal {
  const row = historyObject(value, relationKeys);
  const run = terminalRun(row.run, repositoryId, end);
  const result = {
    ...relation(row),
    run,
    ...(row.observedAt !== undefined
      ? { observedAt: historyTime(row.observedAt, end, terminalEnd(run)) }
      : {}),
  };
  verifyRelation(result);
  return result;
}

function pending(value: unknown, repositoryId: string, end: number): GitHubHistoryPending {
  const row = historyObject(value, relationKeys);
  const run = pendingIdentity(row.run, repositoryId, end);
  const result = {
    ...relation(row),
    run,
    observedAt: historyTime(row.observedAt, end, Date.parse(run.createdAt)),
  };
  verifyRelation(result);
  return result;
}

function stages(
  value: unknown,
  repositoryId: string,
  end: number,
  at: number,
): NonNullable<GitHubHistoryCheckpoint["stageHistory"]> {
  const row = historyObject(value, ["windowStart", "windowEnd", "observedAt", "runs"]);
  const windowEnd = historyTime(row.windowEnd, end);
  const windowStart = historyTime(row.windowStart, Date.parse(windowEnd));
  if (Date.parse(windowEnd) - Date.parse(windowStart) !== GITHUB_HISTORY_MAX_AGE_MS) {
    throw new InvalidResponse();
  }
  const runs = historyArray(row.runs, 100).map((entry) => terminalRun(entry, repositoryId, end));
  if (
    runs.some(
      (run) =>
        run.attempt !== 1 ||
        run.conclusion !== "success" ||
        Date.parse(run.createdAt) < Date.parse(windowStart) ||
        terminalEnd(run) > Date.parse(windowEnd) ||
        !["pull_request", "merge_group", "push"].includes(run.event),
    )
  ) {
    throw new InvalidResponse();
  }
  unique(runs.map((run) => JSON.stringify([run.id, run.attempt])));
  return {
    windowStart,
    windowEnd,
    observedAt: historyTime(row.observedAt, end, Date.parse(windowEnd)),
    runs: runs.filter((run) => Date.parse(run.createdAt) >= at - GITHUB_HISTORY_MAX_AGE_MS),
  };
}

function unique(values: readonly string[]): void {
  if (new Set(values).size !== values.length) {
    throw new InvalidResponse();
  }
}

/** Canonical whitelist admission shared with host storage. Unknown versions/fields fail closed. */
export function parseGitHubHistoryCheckpoint(
  value: unknown,
  scope: GitHubHistoryScope,
  now: string,
): GitHubHistoryCheckpoint | null {
  try {
    boundedJson(value);
    const row = historyObject(value, checkpointKeys);
    const at = Date.parse(timestamp(now));
    if (
      row.version !== 1 ||
      row.repositoryId !== historyText(scope.repositoryId) ||
      row.policyKey !== historyText(scope.policyKey, GITHUB_HISTORY_MAX_POLICY_KEY_LENGTH)
    ) {
      return null;
    }
    const savedAt = historyTime(row.savedAt, at, at - GITHUB_HISTORY_MAX_AGE_MS);
    const end = Date.parse(savedAt);
    const records = historyArray(row.terminal, 128).map((entry) =>
      terminal(entry, scope.repositoryId, end),
    );
    const identities = historyArray(row.pending ?? [], 128).map((entry) =>
      pending(entry, scope.repositoryId, end),
    );
    unique(
      [...records, ...identities].map((item) =>
        JSON.stringify([
          item.pullRequestNodeId,
          item.run.workflowId,
          item.run.id,
          item.run.attempt,
          item.targetSha,
          item.kind,
        ]),
      ),
    );
    return {
      version: 1,
      repositoryId: scope.repositoryId,
      policyKey: scope.policyKey,
      savedAt,
      terminal: records.filter((item) => terminalEnd(item.run) >= at - BOARD_HISTORY_WINDOW_MS),
      pending: identities.filter(
        (item) => Date.parse(item.observedAt) >= at - BOARD_HISTORY_WINDOW_MS,
      ),
      ...(row.stageHistory !== undefined
        ? { stageHistory: stages(row.stageHistory, scope.repositoryId, end, at) }
        : {}),
    };
  } catch {
    return null;
  }
}
