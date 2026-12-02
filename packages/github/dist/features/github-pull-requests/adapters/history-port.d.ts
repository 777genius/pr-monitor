import type { Conclusion, WorkflowRun } from "@pr-monitor/core";
/** The host additionally scopes this port to its current account, project and authority lease. */
export interface GitHubHistoryScope {
    readonly repositoryId: string;
    readonly policyKey: string;
}
/** Immutable reconciliation identity only. This record makes no running/completion claim. */
export interface GitHubHistoryRunIdentity {
    readonly id: number;
    readonly nodeId?: string;
    readonly workflowId: number;
    readonly attempt: number;
    readonly repositoryId: string;
    readonly repositoryDatabaseId?: number;
    readonly headRepositoryId: string;
    readonly headRepositoryDatabaseId?: number;
    readonly headSha: string;
    readonly event: string;
    readonly headBranch: string;
    readonly createdAt: string;
    readonly definitionPath?: string;
}
/** Whitelisted terminal timings; no provider payload, PR text, URL or current readiness. */
export interface GitHubHistoryRun extends GitHubHistoryRunIdentity {
    /** Optional only for older version-one records; a workflow label is not PR/transcript text. */
    readonly name?: string;
    readonly conclusion: Conclusion;
    readonly startedAt: string;
    readonly updatedAt: string;
    readonly jobs: readonly {
        readonly id: number;
        readonly name: string;
        readonly conclusion: Conclusion;
        readonly createdAt: string | null;
        readonly startedAt: string | null;
        readonly completedAt: string | null;
    }[];
    readonly definition?: NonNullable<WorkflowRun["definition"]>;
}
export interface GitHubHistoryRelation {
    readonly pullRequestNodeId: string;
    readonly pullRequestNumber: number;
    readonly headRepositoryId: string;
    readonly targetSha: string;
    readonly kind: "checks" | "queue" | "verify";
}
export interface GitHubHistoryTerminal extends GitHubHistoryRelation {
    /** Missing in an older version-one record: admit history without a CI freshness claim. */
    readonly observedAt?: string;
    readonly run: GitHubHistoryRun;
}
export interface GitHubHistoryPending extends GitHubHistoryRelation {
    readonly observedAt: string;
    readonly run: GitHubHistoryRunIdentity;
}
export interface GitHubHistoryCheckpoint extends GitHubHistoryScope {
    readonly version: 1;
    readonly savedAt: string;
    readonly terminal: readonly GitHubHistoryTerminal[];
    /** Older version-one checkpoints may omit these optional continuity fields. */
    readonly pending?: readonly GitHubHistoryPending[];
    readonly stageHistory?: {
        readonly windowStart: string;
        readonly windowEnd: string;
        readonly observedAt: string;
        readonly runs: readonly GitHubHistoryRun[];
    };
}
/**
 * Optional host storage, never a library-owned database. load follows fresh repository inventory.
 * stage is a candidate only: the host commits it atomically after its final authority/publication
 * fence, and discards it on cancellation, supersession, signout or revocation.
 */
export interface GitHubHistoryStore {
    readonly load: (scope: GitHubHistoryScope, signal?: AbortSignal) => Promise<unknown>;
    readonly stage: (scope: GitHubHistoryScope, checkpoint: GitHubHistoryCheckpoint, signal?: AbortSignal) => Promise<void>;
}
export declare const GITHUB_HISTORY_MAX_BYTES: number;
export declare const GITHUB_HISTORY_MAX_AGE_MS: number;
/** Includes JSON escaping of all 25 supported 512-character deployment job names. */
export declare const GITHUB_HISTORY_MAX_POLICY_KEY_LENGTH: number;
//# sourceMappingURL=history-port.d.ts.map