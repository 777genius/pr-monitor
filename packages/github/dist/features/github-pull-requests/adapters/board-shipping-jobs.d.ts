import type { RepositoryBoardShippingDeployment, WorkflowJob, WorkflowRun } from "@pr-monitor/core";
import { type ReadContext, type SourceItems } from "./pagination.js";
export interface ShippingJob {
    readonly nodeId: string;
    readonly job: WorkflowJob;
}
export declare function readShippingJobs(prefix: string, run: WorkflowRun, context: ReadContext): Promise<SourceItems<ShippingJob>>;
/** The specific-attempt REST job must be the very check node nested under this verified run. */
export declare function proveShippingJobs(value: unknown, source: SourceItems<ShippingJob>, run: WorkflowRun, options: {
    readonly includeDeployments: boolean;
    readonly observedAt: string;
}): {
    jobs: WorkflowJob[];
    deployments: RepositoryBoardShippingDeployment[];
    coverage: "complete" | "partial";
};
//# sourceMappingURL=board-shipping-jobs.d.ts.map