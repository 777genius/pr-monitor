import type { RepositoryBoardPullRequest, SnapshotIssue } from "@pr-monitor/core";
import type { KnownBoardRun, PendingBoardRuns } from "./board-ci-pending.js";
import type { BoardCiRead } from "./board-ci-types.js";
/** Two known old executions per visited PR, charged to the existing CI read budget. */
export declare function reconcileKnownRuns(pr: RepositoryBoardPullRequest, input: BoardCiRead, pending: PendingBoardRuns | undefined): Promise<{
    records: KnownBoardRun[];
    issues: SnapshotIssue[];
}>;
//# sourceMappingURL=board-ci-reconciliation.d.ts.map