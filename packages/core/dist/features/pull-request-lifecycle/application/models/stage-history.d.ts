import type { Coverage, WorkflowRun } from "./snapshot.js";
/** Explicit project policy; names are exact observed Actions job names, never patterns. */
export interface RepositoryBoardStageHistoryPolicy {
    readonly deployment?: {
        readonly workflowId: number;
        readonly jobNames: readonly string[];
    };
}
/** Seven-day timing evidence, independent from the board's thirty-hour display/job history. */
export interface RepositoryBoardStageHistory {
    /** Retained restart evidence has not yet been revalidated against the current history source. */
    readonly stale?: boolean;
    readonly repositoryId: string;
    readonly windowStart: string;
    readonly windowEnd: string;
    readonly observedAt: string;
    readonly coverage: Coverage;
    readonly policy: RepositoryBoardStageHistoryPolicy;
    /** Complete verified successful first attempts only; unavailable definitions remain explicit. */
    readonly runs: readonly WorkflowRun[];
}
//# sourceMappingURL=stage-history.d.ts.map