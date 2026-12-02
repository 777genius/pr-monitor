import type { RepositoryBoardPullRequest, WorkflowRun, SnapshotIssue } from "@pr-monitor/core";
import type { BoardCiRead } from "./board-ci-types.js";
export declare function workflowsForTarget(pr: RepositoryBoardPullRequest, targetSha: string, input: BoardCiRead): Promise<{
    runs: import("./pagination.js").SourceItems<WorkflowRun>;
    applicable: WorkflowRun[];
    expanded: import("./workflow-details.js").WorkflowDetails;
}>;
export declare function definitionsForRuns(runs: readonly WorkflowRun[], mergeBuild: boolean, input: BoardCiRead): Promise<{
    runs: WorkflowRun[];
    issues: SnapshotIssue[];
}>;
//# sourceMappingURL=board-ci-runs.d.ts.map