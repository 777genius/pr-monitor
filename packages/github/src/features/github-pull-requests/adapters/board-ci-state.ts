import type { RepositoryBoardPullRequest, RepositoryBoardSnapshot } from "@pr-monitor/core";
import type { BoardCi, BoardCiState } from "./board-ci-types.js";
import { boardCiKey } from "./board-ci-types.js";
import { hasText } from "./validation.js";
import { retainRunHistory } from "./board-ci-history.js";
import { retainPendingRuns } from "./board-ci-pending.js";

export function retainCi(
  previous: BoardCiState | undefined,
  board: RepositoryBoardSnapshot,
  candidates: readonly RepositoryBoardPullRequest[],
): BoardCiState {
  const observed = new Map<string, BoardCi>();
  const visited = new Map<string, number>();
  if (previous?.repositoryId === board.repositoryId) {
    const cutoff = Date.parse(board.generatedAt) - 5 * 60_000;
    for (const pr of candidates) {
      const key = boardCiKey(pr);
      const lastVisit = previous.visited.get(key);
      if (lastVisit !== undefined) {
        visited.set(key, lastVisit);
      }
      const old = previous.observed.get(key);
      if (
        hasText(old?.observedAt) &&
        Date.parse(old.observedAt) >= cutoff &&
        Date.parse(old.observedAt) <= Date.parse(board.generatedAt)
      ) {
        observed.set(key, old);
      }
    }
  }
  return {
    repositoryId: board.repositoryId,
    observed,
    visited,
    runHistory: retainRunHistory(
      previous?.repositoryId === board.repositoryId ? previous.runHistory : undefined,
      board,
    ),
    pendingRuns: retainPendingRuns(
      previous?.repositoryId === board.repositoryId ? previous.pendingRuns : undefined,
      board,
    ),
    ...(previous?.repositoryId === board.repositoryId && previous.stageHistory
      ? { stageHistory: previous.stageHistory }
      : {}),
  };
}

export function boundedCi(state: BoardCiState): BoardCiState {
  const retained = [...state.observed.entries()]
    .toSorted((a, b) => Date.parse(b[1].observedAt ?? "") - Date.parse(a[1].observedAt ?? ""))
    .slice(0, 32);
  return { ...state, observed: new Map(retained) };
}

export function attachCi(
  pr: RepositoryBoardPullRequest,
  enriched: Map<number, BoardCi>,
  observed: Map<string, BoardCi>,
): RepositoryBoardPullRequest {
  const ci = enriched.get(pr.number);
  if (ci && ci.coverage !== "unavailable") {
    return { ...pr, ci };
  }
  const old = observed.get(boardCiKey(pr));
  return old
    ? {
        ...pr,
        ci: {
          ...old,
          stale: true,
          coverage: "partial",
          mergeStateConfirmed: false,
          checks: [],
          checksCoverage: "unavailable",
          runs: old.runs.filter((run) => run.status === "completed"),
        },
      }
    : ci
      ? { ...pr, ci }
      : pr;
}

export function selectCiTargets(
  board: RepositoryBoardSnapshot,
  previous: BoardCiState | undefined,
) {
  const candidates = board.pullRequests.filter(
    (pr) =>
      pr.state === "open" ||
      (pr.state === "merged" &&
        pr.mergeCommitSha !== null &&
        pr.baseBranch === board.defaultBranch),
  );
  const state = retainCi(previous, board, candidates);
  const priority = (pr: (typeof candidates)[number]): number =>
    state.visited.get(boardCiKey(pr)) ?? -1;
  const targets = candidates.toSorted((a, b) => priority(a) - priority(b)).slice(0, 4);
  return { state, targets, candidateCount: candidates.length };
}
