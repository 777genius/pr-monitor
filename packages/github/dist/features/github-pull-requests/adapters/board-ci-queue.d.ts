import type { RepositoryBoardPullRequest, WorkflowRun } from "@pr-monitor/core";
import type { BoardCiRead } from "./board-ci-types.js";
/** The queue's provider-issued commit proves membership; a branch-name pattern never does. */
export declare function readQueueCi(pr: RepositoryBoardPullRequest, input: BoardCiRead): Promise<{
    value?: {
        readonly entryId: string;
        readonly headSha: string;
        readonly runs: readonly WorkflowRun[];
        readonly coverage: import("@pr-monitor/core").Coverage;
        readonly observedAt: string;
    };
    queue: import("@pr-monitor/core").RepositoryBoardQueueEntry | null;
    issues: import("@pr-monitor/core").SnapshotIssue[];
} | undefined>;
//# sourceMappingURL=board-ci-queue.d.ts.map