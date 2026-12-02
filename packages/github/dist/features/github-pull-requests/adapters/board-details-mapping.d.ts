import type { RepositoryBoardPullRequest } from "@pr-monitor/core";
export declare function mapQueue(value: unknown): RepositoryBoardPullRequest["queue"];
export declare function mapReviewThreads(value: unknown): {
    readonly items: RepositoryBoardPullRequest["reviewThreads"];
    readonly count: number | null;
    readonly complete: boolean;
    readonly hasNextPage: boolean;
    readonly endCursor: string | null;
};
export declare function mapTimeline(value: unknown): {
    readonly items: RepositoryBoardPullRequest["timeline"];
    readonly complete: boolean;
    readonly startCursor: string | null;
};
export declare function mapDetails(pullRequest: RepositoryBoardPullRequest, value: unknown): {
    readonly value: RepositoryBoardPullRequest;
    readonly reviewComplete: boolean;
    readonly timelineComplete: boolean;
    readonly reviewAfter: string | null;
    readonly timelineBefore: string | null;
};
//# sourceMappingURL=board-details-mapping.d.ts.map