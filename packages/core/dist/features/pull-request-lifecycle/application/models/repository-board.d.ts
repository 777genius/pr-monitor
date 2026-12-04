import type { RepositoryBoardStageHistory, RepositoryBoardStageHistoryPolicy } from "./stage-history.js";
import type { RepositoryBoardShipping } from "./shipping.js";
export type { RepositoryBoardShipping, RepositoryBoardShippingRun, RepositoryBoardShippingDeployment, } from "./shipping.js";
export type { RepositoryBoardStageHistory, RepositoryBoardStageHistoryPolicy, } from "./stage-history.js";
import type { Check, Coverage, PullRequestReader, PullRequestSummary, ReaderResult, RepositoryKey, SnapshotIssue, WorkflowRun } from "./snapshot.js";
export interface RepositoryBoardReviewComment {
    readonly id: string;
    readonly author: string;
    readonly body: string;
    readonly createdAt: string;
    readonly url: string | null;
}
export interface RepositoryBoardReviewThread {
    readonly id: string;
    readonly isResolved: boolean;
    readonly isOutdated: boolean;
    readonly path: string;
    readonly line: number | null;
    readonly comments: readonly RepositoryBoardReviewComment[];
    readonly commentsComplete: boolean;
}
export type RepositoryBoardTimelineKind = "enqueued" | "ejected" | "merged" | "closed" | "head-updated" | "commit" | "review" | "ready-for-review" | "converted-to-draft" | "unknown";
export interface RepositoryBoardTimelineEvent {
    readonly id: string;
    readonly kind: RepositoryBoardTimelineKind;
    readonly createdAt: string;
    readonly actor: string | null;
    readonly commitSha: string | null;
    readonly ref: string | null;
    readonly reason: string | null;
}
export interface RepositoryBoardQueueEntry {
    readonly id: string;
    readonly position: number | null;
    readonly state: string;
    readonly estimatedTimeToMerge: number | null;
    /** Provider queue commit identity, never inferred from a temporary branch name. */
    readonly headCommit?: {
        readonly sha: string;
        readonly repositoryId: string;
    } | null;
    readonly enqueuedAt?: string | null;
}
/** A completed run whose PR/head or queue relation was verified in an earlier read. */
export interface RepositoryBoardRunHistory {
    readonly pullRequestNodeId: string;
    readonly headRepositoryId: string | null;
    readonly targetSha: string;
    readonly kind: "checks" | "queue" | "verify";
    readonly run: WorkflowRun;
}
/** Reported deployment state is distinct from current production health. */
export interface RepositoryBoardDeployment {
    readonly id: number;
    readonly sha: string;
    readonly environment: string;
    readonly createdAt: string;
    readonly statuses: readonly {
        readonly id: number;
        readonly state: "error" | "failure" | "inactive" | "in_progress" | "queued" | "pending" | "success" | "unknown";
        readonly createdAt: string;
    }[];
    readonly coverage: Coverage;
}
export interface RepositoryBoardPullRequest extends PullRequestSummary {
    readonly nodeId: string;
    readonly headRepositoryId: string | null;
    readonly headRepositoryFullName: string | null;
    readonly baseSha: string | null;
    readonly closedAt: string | null;
    readonly mergedAt: string | null;
    readonly mergeCommitSha: string | null;
    readonly additions: number | null;
    readonly deletions: number | null;
    readonly changedFiles: number | null;
    readonly mergeable: boolean | null;
    readonly mergeState: string | null;
    readonly queue: RepositoryBoardQueueEntry | null;
    readonly reviewThreads: readonly RepositoryBoardReviewThread[];
    readonly reviewThreadCount: number | null;
    readonly reviewThreadsComplete: boolean;
    readonly timeline: readonly RepositoryBoardTimelineEvent[];
    readonly timelineComplete: boolean;
    /** Bounded workflow evidence for the exact open PR head or verified default-branch merge commit. */
    readonly ci?: {
        readonly runs: readonly WorkflowRun[];
        /** Completed bounded history is never evidence for the current head's readiness. */
        readonly history?: readonly RepositoryBoardRunHistory[];
        /** Retained observations are useful history, not an exhaustive initial workflow inventory. */
        readonly historyCoverage?: Coverage;
        readonly queue?: {
            readonly entryId: string;
            readonly headSha: string;
            readonly runs: readonly WorkflowRun[];
            readonly coverage: Coverage;
            readonly observedAt: string;
        };
        readonly checks?: readonly Check[];
        readonly checksCoverage?: Coverage;
        /** Fresh provider merge state confirmed after reading exact-head CI. Not a permission grant. */
        readonly mergeStateConfirmed?: boolean;
        readonly deployments?: {
            readonly items: readonly RepositoryBoardDeployment[];
            readonly coverage: Coverage;
        };
        readonly coverage: Coverage;
        /** Source observation time; a retained older observation is history, not current CI. */
        readonly observedAt?: string;
        readonly stale?: boolean;
    };
}
export interface RepositoryBoardCoverage {
    readonly openPullRequests: Coverage;
    readonly historyPullRequests: Coverage;
    readonly metadata: Coverage;
    readonly reviewThreads: Coverage;
    readonly timeline: Coverage;
    /** Native-only coverage across the selected repository's registered worktrees. */
    readonly localWorktrees?: Coverage;
    /** Native-only coverage of opt-in local session summaries. */
    readonly localSessions?: Coverage;
    /** Native-only coverage of current-user agent process CWD observations. */
    readonly localProcesses?: Coverage;
}
/** Native host observation of an admitted worktree; no filesystem paths or file names cross this boundary. */
export interface RepositoryBoardWorktreeObservation {
    readonly worktreeId: string;
    readonly label: string;
    readonly branch: string;
    readonly headSha: string;
    readonly upstream: {
        readonly ref: string;
        readonly sha: string;
        readonly ahead: number;
    } | null;
    /** Optional local tracking evidence; projection verifies its SHA against GitHub. */
    readonly defaultBase?: {
        readonly ref: string;
        readonly sha: string;
        readonly behind: number;
    } | null;
    /** Native-only committed-tree preview. File names are local evidence, not GitHub data. */
    readonly conflictPreview?: {
        readonly headSha: string;
        readonly baseSha: string;
        readonly paths: readonly string[];
    } | null;
    /** Includes ordinary tracked and untracked files, excludes nested submodule contents. */
    readonly uncommitted: number;
    readonly observedAt: string;
}
export type RepositoryBoardSessionTool = "conductor" | "claude-code" | "opencode" | "bb" | "local-session";
export interface RepositoryBoardSessionMessage {
    readonly role: "user" | "agent";
    /** Bounded, redacted display text; never a raw transcript line. */
    readonly text: string;
    readonly at: string;
}
export interface RepositoryBoardSessionEvent {
    readonly kind: "commit" | "push" | "gate";
    readonly branch: string | null;
    readonly at: string;
    readonly label: string;
    readonly ok: boolean;
    readonly durationMs?: number;
}
export interface RepositoryBoardSessionCommand {
    /** Safe classification label, never the raw shell command or its arguments. */
    readonly command: string;
    readonly branch: string | null;
    readonly startedAt: string;
}
/**
 * Bounded metadata from a registered native session. Folder is relative to
 * the admitted worktree; message previews are redacted. No absolute paths,
 * raw transcript, tool arguments, or process-liveness claims cross this boundary.
 */
export type RepositoryBoardLocalProcessTool = "claude-code" | "codex" | "opencode" | "cursor" | "windsurf" | "gemini" | "kiro" | "kimi" | "pi" | "copilot" | "devin" | "grok" | "aider";
export interface RepositoryBoardLocalProcessObservation {
    readonly id: string;
    readonly worktreeId: string;
    readonly tool: RepositoryBoardLocalProcessTool;
    readonly branch: string;
    /** Relative to the admitted worktree; never an absolute path. */
    readonly folder: string;
    /** Redacted and capped at 200 characters; no raw command arguments are retained. */
    readonly command: string;
    /** Used only for PID/start-time validation inside the native boundary. */
    readonly pid: number;
    readonly startedAt: string;
    readonly observedAt: string;
    readonly source: "agent-teams" | "os";
}
export interface RepositoryBoardSessionActivity {
    readonly id: string;
    readonly worktreeId: string;
    readonly tool: RepositoryBoardSessionTool;
    readonly title: string;
    readonly folder: string;
    readonly branch: string | null;
    /** Freshness-aware transcript/source state; not a raw process-liveness claim. */
    readonly state: "running" | "idle" | "waiting" | "unknown";
    readonly model: string | null;
    readonly start: string;
    readonly end: string;
    readonly activity: readonly (readonly [string, string])[];
    readonly branchActivity: Readonly<Record<string, readonly (readonly [string, string])[]>>;
    readonly lastWords: RepositoryBoardSessionMessage | null;
    readonly recent: readonly RepositoryBoardSessionMessage[];
    readonly activityState: "talking" | "tool" | "waiting" | null;
    /** Session-level sum of known model-priced usage; null if any used model is unpriced. */
    readonly costUsd: number | null;
    /** Input, output and cache tokens observed in the bounded transcript. */
    readonly tokens: number | null;
    /** Latest request input/cache usage divided by the model input window; null when unknown. */
    readonly contextPct: number | null;
    /** Completed local commit/push/quality-gate observations from paired tool results. */
    readonly events?: readonly RepositoryBoardSessionEvent[];
    /** Only transcript-backed pending commands in a fresh session; never a process scan. */
    readonly commands?: readonly RepositoryBoardSessionCommand[];
    /** Conductor workspace links, retained as exact repository PR numbers. */
    readonly linkedPullRequestNumbers?: readonly number[];
    readonly observedAt: string;
}
/** Native, explicitly configured production evidence. Registry tags never prove live state. */
export interface RepositoryBoardProductionObservation {
    readonly environment: string;
    readonly observedAt: string;
    readonly health: {
        readonly commit: string | null;
        readonly healthy: boolean | null;
        readonly observedAt: string;
    } | null;
    readonly registry: RepositoryBoardRegistryObservation | null;
    /** Additional configured images; the projection admits at most four distinct images in total. */
    readonly registries?: readonly RepositoryBoardRegistryObservation[];
}
export interface RepositoryBoardRegistryObservation {
    readonly image: string;
    readonly commit: string;
    readonly tag: string | null;
    readonly candidate: RepositoryBoardImageManifest | null;
    readonly latest: RepositoryBoardImageManifest | null;
    readonly commitMatch: "revision-matched" | "revision-mismatch" | "tag-only" | "unknown";
    readonly relation: "same-digest" | "different-digest" | "unknown";
}
export interface RepositoryBoardImageManifest {
    readonly digest: string;
    readonly revision: string | null;
    readonly platforms: readonly string[];
    readonly sizeBytes: number | null;
    readonly createdAt: string | null;
}
export interface RepositoryBoardSnapshot {
    /** Same-repository run, commit ancestry and deployment-job observations. */
    readonly shipping?: RepositoryBoardShipping;
    readonly repository: RepositoryKey;
    readonly repositoryId: string;
    readonly defaultBranch: string | null;
    readonly windowStart: string;
    readonly generatedAt: string;
    /** Optional separate provider timestamp when the native host adds later observations. */
    readonly githubObservedAt?: string;
    readonly pullRequests: readonly RepositoryBoardPullRequest[];
    readonly stageHistory?: RepositoryBoardStageHistory;
    /** Optional desktop-only local observation, never furnished by the GitHub reader. */
    readonly localWorktree?: RepositoryBoardWorktreeObservation;
    /** All verified worktrees in the selected repository group; localWorktree remains the selected project. */
    readonly localWorktrees?: readonly RepositoryBoardWorktreeObservation[];
    readonly localSessions?: readonly RepositoryBoardSessionActivity[];
    /** Opt-in current-user process CWD evidence, with PID/start-time identity kept host-side. */
    readonly localProcesses?: readonly RepositoryBoardLocalProcessObservation[];
    readonly production?: RepositoryBoardProductionObservation;
    readonly coverage: RepositoryBoardCoverage;
    readonly issues: readonly SnapshotIssue[];
}
export interface RepositoryBoardReadRequest {
    readonly repository: RepositoryKey;
    readonly windowStart: string;
    /** Optional source request, allowed only by a host that explicitly enables deployment reads. */
    readonly includeDeployments?: boolean;
    /** Bounded slow history, requested separately from current evidence. */
    readonly stageHistory?: RepositoryBoardStageHistoryPolicy;
    readonly signal?: AbortSignal;
}
export interface RepositoryBoardReader {
    readonly read: (request: RepositoryBoardReadRequest) => Promise<ReaderResult<RepositoryBoardSnapshot>>;
}
/** The legacy list/get reader remains intact; repository-level evidence is an additive optional capability. */
export type PullRequestReaderWithBoard = PullRequestReader & {
    readonly repositoryBoard?: RepositoryBoardReader["read"];
};
//# sourceMappingURL=repository-board.d.ts.map