import type { Check, PullRequestSummary, RepositoryKey, Review, WorkflowJob, WorkflowRun } from "@pr-monitor/core";
export declare function mapPullRequest(value: unknown, repository: RepositoryKey, expectedRepositoryId?: string): PullRequestSummary;
export declare function mapCheck(value: unknown): Check;
export declare function mapStatus(value: unknown, headSha: string): Check;
export declare function mapJob(value: unknown): WorkflowJob;
export declare function mapRun(value: unknown, repository: RepositoryKey, jobs?: readonly WorkflowJob[]): WorkflowRun;
export declare function mapReview(value: unknown): Review;
export declare function responseItems(body: unknown, key?: string): readonly unknown[];
export declare function mapMerge(body: unknown): {
    readonly mergeable: boolean | null;
    readonly state: string;
};
//# sourceMappingURL=mapping.d.ts.map