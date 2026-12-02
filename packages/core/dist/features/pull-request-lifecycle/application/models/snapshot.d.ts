/** Provider-neutral read models. Timestamps are ISO-8601 strings; unavailable facts are null. */
export interface RepositoryKey {
    readonly provider: "github";
    readonly owner: string;
    readonly repo: string;
}
export interface PullRequestKey {
    readonly repository: RepositoryKey;
    readonly number: number;
}
export interface PullRequestSummary extends PullRequestKey {
    /** Immutable base-repository identity from the same provider PR response, when available. */
    readonly repositoryId?: string;
    readonly title: string;
    readonly url: string;
    readonly author: string;
    readonly headSha: string;
    readonly headBranch: string;
    readonly baseBranch: string;
    readonly state: "open" | "closed" | "merged";
    readonly draft: boolean;
    readonly createdAt: string;
    readonly updatedAt: string;
}
export type ExecutionStatus = "queued" | "in_progress" | "completed" | "waiting" | "pending" | "requested" | "unknown";
export type Conclusion = "success" | "failure" | "cancelled" | "timed_out" | "neutral" | "skipped" | "action_required" | "stale" | "startup_failure" | "unknown";
export interface Check {
    readonly id: string;
    /** Stable provider/name identity, used to distinguish independent CI providers. */
    readonly context: string;
    readonly name: string;
    readonly headSha: string;
    readonly status: ExecutionStatus;
    readonly conclusion: Conclusion | null;
    readonly startedAt: string | null;
    readonly completedAt: string | null;
    readonly url: string | null;
    readonly source: "check" | "status";
}
export interface WorkflowJob {
    readonly id: number;
    readonly name: string;
    readonly status: ExecutionStatus;
    readonly conclusion: Conclusion | null;
    readonly createdAt: string | null;
    readonly startedAt: string | null;
    readonly completedAt: string | null;
    readonly url: string | null;
}
export interface WorkflowRun {
    readonly id: number;
    readonly nodeId?: string;
    readonly workflowId: number;
    /** Provider event and PR association, when present. Not inferred from branch names. */
    readonly event?: string;
    readonly headBranch?: string;
    readonly pullRequestNumbers?: readonly number[];
    readonly repositoryId?: string;
    readonly headRepositoryId?: string;
    readonly repositoryDatabaseId?: number;
    readonly headRepositoryDatabaseId?: number;
    readonly pullRequestRefs?: readonly {
        number: number;
        headSha: string;
        headRepositoryDatabaseId: number;
        baseRepositoryDatabaseId: number;
    }[];
    readonly definitionPath?: string;
    readonly definition?: {
        readonly commitSha: string;
        readonly blobSha: string;
        readonly path: string;
        /** Provider proof of the executed file; its revision can differ from a PR head SHA. */
        readonly runBinding?: {
            readonly runId: number;
            readonly runNodeId: string;
            readonly workflowId: number;
            readonly attempt: number;
            readonly repositoryId: string;
            readonly headSha: string;
            readonly event: string;
        };
        readonly jobs: readonly {
            readonly id: string;
            readonly label: string;
            readonly bases: readonly string[];
            readonly needs: readonly string[];
            readonly gated: boolean;
            readonly reusable: boolean;
        }[];
    };
    readonly jobsCoverage?: Coverage;
    readonly name: string;
    readonly headSha: string;
    readonly attempt: number;
    readonly status: ExecutionStatus;
    readonly conclusion: Conclusion | null;
    readonly createdAt: string;
    readonly startedAt: string | null;
    readonly updatedAt: string;
    readonly url: string;
    readonly jobs: readonly WorkflowJob[];
}
export interface Review {
    readonly id: number;
    readonly author: string;
    readonly state: "approved" | "changes_requested" | "commented" | "dismissed" | "pending" | "unknown";
    readonly commitSha: string | null;
    readonly submittedAt: string | null;
    readonly url: string | null;
}
export type Coverage = "complete" | "partial" | "unavailable";
export type ReaderErrorKind = "unauthorized" | "forbidden" | "not_found" | "rate_limited" | "offline" | "invalid_response" | "invalid_request" | "aborted" | "unknown";
export interface ReaderError {
    readonly kind: ReaderErrorKind;
    /** Safe fixed description; never raw provider errors, headers, or credentials. */
    readonly message: string;
    readonly retryAt: string | null;
}
export interface SnapshotIssue {
    readonly section: "checks" | "workflows" | "jobs" | "reviews" | "head" | "repository" | "timeline" | "merge_queue" | "deployments";
    readonly code: ReaderErrorKind | "truncated" | "head_changed" | "source_permission_missing";
    readonly message: string;
    readonly retryAt: string | null;
}
export interface PullRequestSnapshot {
    readonly pullRequest: PullRequestSummary;
    readonly checks: readonly Check[];
    readonly runs: readonly WorkflowRun[];
    readonly reviews: readonly Review[];
    readonly merge: {
        readonly mergeable: boolean | null;
        /** Provider observation, never inferred from green checks. */
        readonly state: string;
    };
    readonly coverage: {
        readonly checks: Coverage;
        readonly workflows: Coverage;
        readonly jobs: Coverage;
        readonly reviews: Coverage;
    };
    readonly fetchedAt: string;
    readonly issues: readonly SnapshotIssue[];
}
export type ReaderResult<T> = {
    readonly ok: true;
    readonly value: T;
} | {
    readonly ok: false;
    readonly error: ReaderError;
};
export interface PullRequestPage {
    readonly items: readonly PullRequestSummary[];
    readonly nextPage: number | null;
    readonly fetchedAt: string;
}
export interface PullRequestReader {
    readonly list: (request: {
        readonly repository: RepositoryKey;
        readonly page?: number;
        readonly signal?: AbortSignal;
    }) => Promise<ReaderResult<PullRequestPage>>;
    readonly get: (request: {
        readonly pullRequest: PullRequestKey;
        readonly signal?: AbortSignal;
    }) => Promise<ReaderResult<PullRequestSnapshot>>;
}
export interface LifecycleView {
    readonly ageMs: number | null;
    readonly ci: "unknown" | "queued" | "running" | "failed" | "attention" | "passed";
    readonly review: "unknown" | "pending" | "changes_requested" | "approved";
    readonly merge: "merged" | "closed" | "draft" | "conflicts" | "blocked" | "unknown";
    readonly stale: boolean;
}
//# sourceMappingURL=snapshot.d.ts.map