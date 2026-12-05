import type { RepositoryBoardReadRequest, RepositoryBoardSnapshot } from "@pr-monitor/core";
import type { GitHubHistoryCheckpoint } from "./history-port.js";
import type { BoardCiState } from "./board-ci-types.js";
/** Called only after the new reader has obtained the current immutable repository inventory. */
export declare function restoreHistory(checkpoint: GitHubHistoryCheckpoint, board: RepositoryBoardSnapshot, request: RepositoryBoardReadRequest): BoardCiState;
//# sourceMappingURL=history-restoration.d.ts.map