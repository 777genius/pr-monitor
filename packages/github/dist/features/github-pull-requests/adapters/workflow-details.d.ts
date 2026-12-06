import type { Coverage, RepositoryKey, SnapshotIssue, WorkflowRun } from "@pr-monitor/core";
import { type ReadContext, type SourceItems } from "./pagination.js";
interface Expansion {
    readonly prefix: string;
    readonly repository: RepositoryKey;
    readonly maxRuns: number;
    readonly maxAttempts: number;
}
export interface WorkflowDetails {
    readonly runs: readonly WorkflowRun[];
    readonly coverage: Coverage;
    readonly issues: readonly SnapshotIssue[];
}
export declare function expandWorkflows(workflows: SourceItems<WorkflowRun>, input: Expansion, context: ReadContext): Promise<WorkflowDetails>;
export {};
//# sourceMappingURL=workflow-details.d.ts.map