import type { RepositoryBoardSnapshot } from "@pr-monitor/core";
import type { BoardCiState } from "./board-ci-types.js";
import type { GitHubHistoryCheckpoint, GitHubHistoryScope } from "./history-port.js";
/** Serialize explicit timing/identity fields only, then apply the same admission as host disk reads. */
export declare function serializeHistory(state: BoardCiState, board: RepositoryBoardSnapshot, scope: GitHubHistoryScope): GitHubHistoryCheckpoint;
//# sourceMappingURL=history-serialization.d.ts.map