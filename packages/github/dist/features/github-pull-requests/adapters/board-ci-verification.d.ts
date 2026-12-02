import type { RepositoryBoardPullRequest, SnapshotIssue } from "@pr-monitor/core";
import type { BoardCiRead } from "./board-ci-types.js";
interface Verification {
    issues: readonly SnapshotIssue[];
    mergeStateConfirmed: boolean;
}
interface QueueVerification {
    queue: RepositoryBoardPullRequest["queue"];
    unchanged: boolean;
    issues: readonly SnapshotIssue[];
}
export declare function verifyBoardQueue(pr: RepositoryBoardPullRequest, input: BoardCiRead): Promise<QueueVerification>;
export declare function verifyBoardHead(pr: RepositoryBoardPullRequest, targetSha: string, input: BoardCiRead): Promise<Verification>;
export {};
//# sourceMappingURL=board-ci-verification.d.ts.map