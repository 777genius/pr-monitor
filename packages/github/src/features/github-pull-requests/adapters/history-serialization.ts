import type {
  RepositoryBoardPullRequest,
  RepositoryBoardSnapshot,
  WorkflowRun,
} from "@pr-monitor/core";
import type { BoardCiState } from "./board-ci-types.js";
import { boardCiKey } from "./board-ci-types.js";
import type { KnownBoardRun } from "./board-ci-pending.js";
import type {
  GitHubHistoryCheckpoint,
  GitHubHistoryPending,
  GitHubHistoryRun,
  GitHubHistoryScope,
  GitHubHistoryTerminal,
} from "./history-port.js";
import { GITHUB_HISTORY_MAX_BYTES } from "./history-port.js";
import { historyIdentity, terminalRun } from "./history-validation.js";
import { parseGitHubHistoryCheckpoint } from "./history-checkpoint.js";

function serializeTerminalRun(
  run: WorkflowRun,
  scope: GitHubHistoryScope,
  now: string,
): GitHubHistoryRun | null {
  if (
    run.status !== "completed" ||
    run.jobsCoverage !== "complete" ||
    run.jobs.some((job) => job.status !== "completed")
  ) {
    return null;
  }
  try {
    const identity = historyIdentity(run, scope.repositoryId, Date.parse(now));
    return terminalRun(
      {
        ...identity,
        name: run.name,
        conclusion: run.conclusion,
        startedAt: run.startedAt,
        updatedAt: run.updatedAt,
        jobs: run.jobs.map((job) => ({
          id: job.id,
          name: job.name,
          conclusion: job.conclusion,
          createdAt: job.createdAt,
          startedAt: job.startedAt,
          completedAt: job.completedAt,
        })),
        ...(run.definition ? { definition: run.definition } : {}),
      },
      scope.repositoryId,
      Date.parse(now),
    );
  } catch {
    return null;
  }
}

function relation(item: KnownBoardRun, pr: RepositoryBoardPullRequest) {
  return {
    pullRequestNodeId: item.pullRequestNodeId,
    pullRequestNumber: pr.number,
    headRepositoryId: item.headRepositoryId!,
    targetSha: item.targetSha,
    kind: item.kind,
  };
}

function terminalRecords(
  state: BoardCiState,
  board: RepositoryBoardSnapshot,
  scope: GitHubHistoryScope,
): GitHubHistoryTerminal[] {
  const prs = new Map(board.pullRequests.map((pr) => [pr.nodeId, pr]));
  return [...state.runHistory.values()]
    .flat()
    .flatMap((item) => {
      const pr = prs.get(item.pullRequestNodeId);
      if (!pr || item.headRepositoryId === null) {
        return [];
      }
      const run = serializeTerminalRun(item.run, scope, board.generatedAt);
      if (!run) {
        return [];
      }
      const ci = state.observed.get(boardCiKey(pr));
      const source = item.kind === "queue" ? ci?.queue : ci;
      const observedAt =
        source?.runs.some(
          (candidate) =>
            candidate.id === run.id &&
            candidate.attempt === run.attempt &&
            candidate.headSha === run.headSha,
        ) === true
          ? source.observedAt
          : undefined;
      return [{ ...relation(item, pr), run, ...(observedAt !== undefined ? { observedAt } : {}) }];
    })
    .slice(0, 128);
}

function pendingRecords(
  state: BoardCiState,
  board: RepositoryBoardSnapshot,
  scope: GitHubHistoryScope,
): GitHubHistoryPending[] {
  const prs = new Map(board.pullRequests.map((pr) => [pr.nodeId, pr]));
  return [...state.pendingRuns.values()]
    .flatMap((item) => {
      const pr = prs.get(item.observation.pullRequestNodeId);
      if (!pr || item.observation.headRepositoryId === null) {
        return [];
      }
      try {
        return [
          {
            ...relation(item.observation, pr),
            observedAt: new Date(item.observedAt).toISOString(),
            run: historyIdentity(
              item.observation.run,
              scope.repositoryId,
              Date.parse(board.generatedAt),
            ),
          },
        ];
      } catch {
        return [];
      }
    })
    .slice(0, 128);
}

/** Serialize explicit timing/identity fields only, then apply the same admission as host disk reads. */
export function serializeHistory(
  state: BoardCiState,
  board: RepositoryBoardSnapshot,
  scope: GitHubHistoryScope,
): GitHubHistoryCheckpoint {
  const terminal = terminalRecords(state, board, scope);
  const pending = pendingRecords(state, board, scope);
  const stage = state.stageHistory;
  const runs = (stage?.runs ?? [])
    .flatMap((run) => {
      const result = serializeStageRun(run, scope, board.generatedAt);
      return result ? [result] : [];
    })
    .slice(0, 100);
  const value: GitHubHistoryCheckpoint = {
    version: 1,
    ...scope,
    savedAt: board.generatedAt,
    terminal,
    pending,
    ...(stage
      ? {
          stageHistory: {
            windowStart: stage.windowStart,
            windowEnd: stage.windowEnd,
            observedAt: stage.observedAt,
            runs,
          },
        }
      : {}),
  };
  while (new TextEncoder().encode(JSON.stringify(value)).length > GITHUB_HISTORY_MAX_BYTES) {
    const largest = [terminal, pending, runs].toSorted((a, b) => b.length - a.length)[0]!;
    largest.pop();
  }
  const admitted = parseGitHubHistoryCheckpoint(value, scope, board.generatedAt);
  if (!admitted) {
    throw new Error("Historical CI facts could not be serialized safely.");
  }
  return admitted;
}

function serializeStageRun(run: WorkflowRun, scope: GitHubHistoryScope, end: string) {
  return run.attempt === 1 && run.conclusion === "success"
    ? serializeTerminalRun(run, scope, end)
    : null;
}
