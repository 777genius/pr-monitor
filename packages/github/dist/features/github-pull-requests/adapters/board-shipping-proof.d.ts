import type { RepositoryBoardShippingRun, RepositoryBoardSnapshot, WorkflowRun } from "@pr-monitor/core";
import { type ShippingJob } from "./board-shipping-jobs.js";
import type { SourceItems } from "./pagination.js";
import type { GitHubGraphQLTransport } from "./transport.js";
export interface ShippingCandidate {
    readonly run: WorkflowRun;
    readonly jobs: SourceItems<ShippingJob>;
}
/** One bounded document ties run, repository, immutable ancestry and exact attempt-job identities together. */
export declare function readShippingProof(input: {
    board: RepositoryBoardSnapshot;
    candidates: readonly ShippingCandidate[];
    graphql: GitHubGraphQLTransport;
    includeDeployments: boolean;
    now: () => string;
    signal?: AbortSignal;
}): Promise<RepositoryBoardShippingRun[]>;
//# sourceMappingURL=board-shipping-proof.d.ts.map