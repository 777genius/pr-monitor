import type { Coverage, WorkflowRun } from "./snapshot.js";
import type { RepositoryBoardStageHistoryPolicy } from "./stage-history.js";
/** A job's provider-owned deployment relation, not a job-name or timestamp guess. */
export interface RepositoryBoardShippingDeployment {
    readonly id: string;
    readonly jobId: number;
    readonly repositoryId: string;
    readonly sha: string;
    readonly environment: string;
    readonly state: string;
    readonly observedAt: string | null;
    /** Bounded provider history; an inactive latest state does not erase an earlier success. */
    readonly statusHistory?: {
        readonly coverage: Coverage;
        readonly items: readonly {
            readonly id: string;
            readonly state: string;
            readonly environment: string | null;
            readonly createdAt: string;
        }[];
    };
}
/** An exact default-branch run and a bounded positive ancestry witness for its commit. */
export interface RepositoryBoardShippingRun {
    readonly run: WorkflowRun;
    readonly commitHistory: {
        readonly repositoryId: string;
        readonly headSha: string;
        /** Includes the run commit. Missing commits are unknown, including in a truncated history. */
        readonly commits: readonly string[];
        readonly coverage: Coverage;
    };
    readonly deployments: readonly RepositoryBoardShippingDeployment[];
}
export interface RepositoryBoardShipping {
    readonly repositoryId: string;
    readonly defaultBranch: string;
    readonly observedAt: string;
    readonly coverage: Coverage;
    readonly policy: RepositoryBoardStageHistoryPolicy;
    readonly runs: readonly RepositoryBoardShippingRun[];
}
//# sourceMappingURL=shipping.d.ts.map