import type { PullRequestReader, PullRequestPage, PullRequestSnapshot, PullRequestSummary, ReaderResult, SnapshotIssue } from "@pr-monitor/core";
import type { Sources, ReaderContext } from "./reader-context.js";
import { type ReadContext } from "./pagination.js";
import type { Read } from "./request-client.js";
export declare function listPullRequests(request: Parameters<PullRequestReader["list"]>[0], context: ReaderContext): Promise<ReaderResult<PullRequestPage>>;
export declare function collectSources(prefix: string, request: PullRequestSnapshot["pullRequest"], context: ReadContext): Promise<Sources>;
export declare function verifyHead(prefix: string, original: PullRequestSummary, read: Read, expectedRepositoryId?: string): Promise<readonly SnapshotIssue[]>;
export declare function getPullRequest(request: Parameters<PullRequestReader["get"]>[0], context: ReaderContext, verifyRead: Read): Promise<ReaderResult<PullRequestSnapshot>>;
//# sourceMappingURL=pull-request-reader.d.ts.map