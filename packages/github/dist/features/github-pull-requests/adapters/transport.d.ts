import type { GitHubHistoryStore } from "./history-port.js";
/** A credential-owning host implements these bounded, read-only provider ports. */
export type GitHubGraphQLOperation = "repository-board-inventory" | "repository-board-details" | "repository-board-workflow-files" | "repository-board-shipping" | "repository-board-continuation";
export interface GitHubGraphQLRequest {
    readonly operation: GitHubGraphQLOperation;
    readonly variables: Readonly<Record<string, unknown>>;
    readonly signal?: AbortSignal;
}
export interface GitHubRequest {
    readonly path: string;
    readonly headers: Readonly<Record<string, string>>;
    readonly signal?: AbortSignal;
}
export interface GitHubResponse {
    readonly status: number;
    readonly headers: Readonly<Record<string, string>>;
    readonly body: unknown;
}
export type GitHubGraphQLTransport = (request: GitHubGraphQLRequest) => Promise<GitHubResponse>;
/** Existing GET transport with a separate allowlisted GraphQL read operation. */
export interface GitHubTransport {
    (request: GitHubRequest): Promise<GitHubResponse>;
    readonly graphql?: GitHubGraphQLTransport;
}
export interface GitHubReaderOptions {
    readonly transport: GitHubTransport;
    /** Optional host-owned, authority-scoped historical timing persistence. */
    readonly history?: GitHubHistoryStore;
    readonly graphql?: GitHubGraphQLTransport;
    readonly now?: () => string;
    /** Trusted host grant identity; mismatched inventory or PR responses fail before publication. */
    readonly expectedRepositoryId?: string;
    /** Trusted host opt-in; deployment permissions may differ from Actions permissions. */
    readonly observeDeployments?: boolean;
    /** Bounded pagination per source; omitted pages are reported as partial. Default 3, maximum 10. */
    readonly maxPages?: number;
    /** Maximum workflow runs whose attempts/jobs are expanded. Default 4, maximum 10. */
    readonly maxRuns?: number;
    /** Most recent attempts per run, including current. Default 2, maximum 3. */
    readonly maxAttempts?: number;
    /** Repository inventory pages. Open PR inventory and recent closed history are paged independently. */
    readonly maxBoardPages?: number;
    /** Total GraphQL requests per board slice, including queue, workflow-file and shipping proof; default/max 40. */
    readonly maxBoardGraphQLCalls?: number;
    /** Maximum PRs whose review/queue/timeline details are expanded per refresh. Default 900. */
    readonly maxBoardDetails?: number;
    /** Additional review-thread pages per PR. Default 10, maximum 20. */
    readonly maxReviewPages?: number;
    /** Additional timeline pages per PR. Default 5, maximum 20. */
    readonly maxTimelinePages?: number;
}
//# sourceMappingURL=transport.d.ts.map