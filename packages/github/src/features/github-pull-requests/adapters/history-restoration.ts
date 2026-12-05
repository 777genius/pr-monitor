import type {
  RepositoryBoardReadRequest,
  RepositoryBoardPullRequest,
  RepositoryBoardSnapshot,
  WorkflowRun,
} from "@pr-monitor/core";
import type {
  GitHubHistoryCheckpoint,
  GitHubHistoryRun,
  GitHubHistoryRunIdentity,
} from "./history-port.js";
import type { BoardCiState } from "./board-ci-types.js";
import { boardCiKey } from "./board-ci-types.js";
import { knownRunKey } from "./board-ci-pending.js";
import { historyPolicy } from "./stage-history-policy.js";

function restoreIdentity(
  run: GitHubHistoryRunIdentity,
  board: RepositoryBoardSnapshot,
): WorkflowRun {
  return {
    ...run,
    name: `Workflow ${run.workflowId}`,
    status: "unknown",
    conclusion: null,
    startedAt: null,
    updatedAt: run.createdAt,
    jobs: [],
    jobsCoverage: "unavailable",
    url: `https://github.com/${board.repository.owner}/${board.repository.repo}/actions/runs/${run.id}/attempts/${run.attempt}`,
  };
}

function restoreRun(run: GitHubHistoryRun, board: RepositoryBoardSnapshot): WorkflowRun {
  return {
    ...restoreIdentity(run, board),
    ...run,
    status: "completed",
    jobsCoverage: "complete",
    jobs: run.jobs.map((job) => ({
      ...job,
      status: "completed",
      url: `https://github.com/${board.repository.owner}/${board.repository.repo}/actions/runs/${run.id}/job/${job.id}`,
    })),
  };
}

/** Called only after the new reader has obtained the current immutable repository inventory. */
export function restoreHistory(
  checkpoint: GitHubHistoryCheckpoint,
  board: RepositoryBoardSnapshot,
  request: RepositoryBoardReadRequest,
): BoardCiState {
  const state: BoardCiState = {
    repositoryId: board.repositoryId,
    observed: new Map(),
    visited: new Map(),
    runHistory: new Map(),
    pendingRuns: new Map(),
  };
  const prs = new Map(board.pullRequests.map((pr) => [pr.nodeId, pr]));
  restoreTerminal(checkpoint, board, state, prs);
  restorePending(checkpoint, board, state, prs);
  restoreStages(checkpoint, board, request, state);
  return state;
}

function restoreTerminal(
  checkpoint: GitHubHistoryCheckpoint,
  board: RepositoryBoardSnapshot,
  state: BoardCiState,
  prs: ReadonlyMap<string, RepositoryBoardPullRequest>,
): void {
  for (const item of checkpoint.terminal) {
    const pr = prs.get(item.pullRequestNodeId);
    if (!pr || pr.number !== item.pullRequestNumber) {
      continue;
    }
    const run = restoreRun(item.run, board);
    const observation = {
      pullRequestNodeId: item.pullRequestNodeId,
      headRepositoryId: item.headRepositoryId,
      targetSha: item.targetSha,
      kind: item.kind,
      run,
    };
    state.runHistory.set(pr.nodeId, [...(state.runHistory.get(pr.nodeId) ?? []), observation]);
    const target = pr.state === "merged" ? pr.mergeCommitSha : pr.headSha;
    if (
      item.kind !== "queue" &&
      item.targetSha === target &&
      item.observedAt !== undefined &&
      item.headRepositoryId === (pr.state === "merged" ? board.repositoryId : pr.headRepositoryId)
    ) {
      const key = boardCiKey(pr);
      const previous = state.observed.get(key);
      state.observed.set(key, {
        runs: [...(previous?.runs ?? []), run],
        coverage: "partial",
        stale: true,
        observedAt:
          previous?.observedAt !== undefined &&
          Date.parse(previous.observedAt) < Date.parse(item.observedAt)
            ? previous.observedAt
            : item.observedAt,
        checks: [],
        checksCoverage: "unavailable",
        mergeStateConfirmed: false,
      });
    }
  }
}

function restorePending(
  checkpoint: GitHubHistoryCheckpoint,
  board: RepositoryBoardSnapshot,
  state: BoardCiState,
  prs: ReadonlyMap<string, RepositoryBoardPullRequest>,
): void {
  for (const item of checkpoint.pending ?? []) {
    const pr = prs.get(item.pullRequestNodeId);
    if (!pr || pr.number !== item.pullRequestNumber) {
      continue;
    }
    const observation = {
      pullRequestNodeId: item.pullRequestNodeId,
      headRepositoryId: item.headRepositoryId,
      targetSha: item.targetSha,
      kind: item.kind,
      run: restoreIdentity(item.run, board),
    };
    state.pendingRuns.set(knownRunKey(observation), {
      observation,
      observedAt: Date.parse(item.observedAt),
      checkedAt: 0,
    });
  }
}

function restoreStages(
  checkpoint: GitHubHistoryCheckpoint,
  board: RepositoryBoardSnapshot,
  request: RepositoryBoardReadRequest,
  state: BoardCiState,
): void {
  if (checkpoint.stageHistory && request.stageHistory !== undefined) {
    const policy = historyPolicy(request.stageHistory);
    const source = checkpoint.stageHistory;
    const runs = source.runs.filter(
      (run) =>
        run.event === "pull_request" ||
        (run.headRepositoryId === board.repositoryId &&
          (run.event === "merge_group" ||
            (run.event === "push" &&
              run.headBranch === board.defaultBranch &&
              run.workflowId === policy.deployment?.workflowId))),
    );
    state.stageHistory = {
      key: JSON.stringify([board.repositoryId, board.defaultBranch, policy]),
      windowStart: source.windowStart,
      windowEnd: source.windowEnd,
      observedAt: source.observedAt,
      runs: runs.map((run) => restoreRun(run, board)),
      pending: [],
      seen: new Set(),
      pushes: 0,
      nextPage: 1,
      expectedTotal: null,
      coverage: "partial",
      truncated: true,
      restored: true,
    };
  }
}
