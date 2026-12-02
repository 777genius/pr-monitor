import type { RepositoryBoardPullRequest, RepositoryBoardShippingDeployment, RepositoryBoardShippingRun, RepositoryBoardSnapshot } from "../models/repository-board.js";
/** Shared admission for timeline, production and observed-outcome scoring. */
export declare function shippingRuns(board: RepositoryBoardSnapshot): RepositoryBoardShippingRun[];
export declare function includesMergedCommit(item: RepositoryBoardShippingRun, pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot): boolean;
export declare function shippingTargetDeployments(item: RepositoryBoardShippingRun, environment: string): RepositoryBoardShippingDeployment[];
/** Select actual target evidence; replacement needs the same workflow and positive immutable ancestry. */
export declare function selectShippingRun(board: RepositoryBoardSnapshot, pr: RepositoryBoardPullRequest, environment?: string | undefined): {
    selected: RepositoryBoardShippingRun;
    superseded: RepositoryBoardShippingRun[];
} | null;
/** Native registry reads use the same selected shipper as the board; a missing proof retains the exact merge SHA. */
export declare function repositoryBoardProductionCommit(board: RepositoryBoardSnapshot, environment?: string): string | null;
/** Reject reports that predate their exact job; a successful status may precede the job's final cleanup. */
export declare function shippingDeploymentTime(deployment: RepositoryBoardShippingDeployment, item: RepositoryBoardShippingRun, wall: number): number | null;
/** A successful target report is an actual outcome, not a claim that this deployment remains live. */
export declare function shippingDeploymentAt(board: RepositoryBoardSnapshot, pr: RepositoryBoardPullRequest, environment: string): number | null;
//# sourceMappingURL=shipping-evidence.d.ts.map