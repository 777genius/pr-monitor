import type { RepositoryBoardReadRequest, RepositoryBoardSnapshot, SnapshotIssue } from "@pr-monitor/core";
import type { GitHubReaderOptions } from "./transport.js";
import type { BoardCiState } from "./board-ci-types.js";
export interface BoardHistoryAccess {
    readonly restore: (board: RepositoryBoardSnapshot) => Promise<{
        state: BoardCiState | undefined;
        issues: SnapshotIssue[];
    }>;
    readonly stage: (board: RepositoryBoardSnapshot, state: BoardCiState) => Promise<SnapshotIssue[]>;
}
export declare function createHistoryAccess(options: GitHubReaderOptions, request: RepositoryBoardReadRequest, current: () => boolean): BoardHistoryAccess | undefined;
//# sourceMappingURL=history-access.d.ts.map