import type { RepositoryBoardPullRequest, RepositoryBoardSnapshot } from "@pr-monitor/core";
import type { BoardCi, BoardCiState } from "./board-ci-types.js";
export declare function retainCi(previous: BoardCiState | undefined, board: RepositoryBoardSnapshot, candidates: readonly RepositoryBoardPullRequest[]): BoardCiState;
export declare function boundedCi(state: BoardCiState): BoardCiState;
export declare function attachCi(pr: RepositoryBoardPullRequest, enriched: Map<number, BoardCi>, observed: Map<string, BoardCi>): RepositoryBoardPullRequest;
export declare function selectCiTargets(board: RepositoryBoardSnapshot, previous: BoardCiState | undefined): {
    state: BoardCiState;
    targets: RepositoryBoardPullRequest[];
    candidateCount: number;
};
//# sourceMappingURL=board-ci-state.d.ts.map