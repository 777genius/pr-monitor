import type { Coverage, RepositoryBoardReadRequest, RepositoryBoardPullRequest, SnapshotIssue } from "@pr-monitor/core";
import type { GitHubGraphQLTransport } from "./transport.js";
export interface BoardContext {
    request: RepositoryBoardReadRequest;
    graphql: GitHubGraphQLTransport;
    now: () => string;
    maxPages: number;
    maxDetails: number;
    maxReviewPages: number;
    maxTimelinePages: number;
    readonly expectedRepositoryId?: string;
}
export interface BoardCursor {
    reviewAfter: string | null;
    timelineBefore: string | null;
    reviewPages: number;
    timelinePages: number;
    trustworthy: boolean;
}
export interface BoardState {
    remainingCalls: number;
    repositoryId: string | null;
    defaultBranch: string | null;
    openCoverage: Coverage;
    historyCoverage: Coverage;
    inventory: Map<string, RepositoryBoardPullRequest>;
    issues: SnapshotIssue[];
    detailCoverage: {
        metadata: Coverage;
        reviews: Coverage;
        timeline: Coverage;
    };
    cursors: Map<string, BoardCursor>;
}
export interface Continuation {
    id: string;
    cursor: BoardCursor;
    includeReview: boolean;
    includeTimeline: boolean;
    node: Record<string, unknown> | null;
    hasErrors: boolean;
}
//# sourceMappingURL=board-context.d.ts.map