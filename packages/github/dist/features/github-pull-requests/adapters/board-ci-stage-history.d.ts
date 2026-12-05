import type { RepositoryBoardReadRequest, RepositoryBoardSnapshot } from "@pr-monitor/core";
import type { BoardCiContext, BoardCiState } from "./board-ci-types.js";
export declare function attachStageHistory(board: RepositoryBoardSnapshot, request: RepositoryBoardReadRequest, context: BoardCiContext, state: BoardCiState): Promise<RepositoryBoardSnapshot>;
//# sourceMappingURL=board-ci-stage-history.d.ts.map