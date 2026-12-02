import type { Coverage, RepositoryBoardSnapshot, RepositoryBoardStageHistoryPolicy, SnapshotIssue, WorkflowRun } from "@pr-monitor/core";
import type { Read } from "./request-client.js";
import type { GitHubGraphQLTransport } from "./transport.js";
export declare const HISTORY_WINDOW_MS: number;
export declare const HISTORY_TTL_MS: number;
export declare const HISTORY_SLICE_CALLS = 8;
export declare const HISTORY_MAX_PAGES = 4;
export declare const HISTORY_MAX_RUNS = 100;
export declare const HISTORY_MAX_PUSHES = 25;
export interface StageHistoryCache {
    /** Restored timings are historical until the slow source has been revalidated. */
    restored?: boolean;
    key: string;
    windowStart: string;
    windowEnd: string;
    observedAt: string;
    nextPage: number | null;
    expectedTotal: number | null;
    pending: WorkflowRun[];
    runs: WorkflowRun[];
    seen: Set<string>;
    pushes: number;
    coverage: Coverage;
    truncated: boolean;
}
export interface StageHistoryRead {
    board: RepositoryBoardSnapshot;
    policy: RepositoryBoardStageHistoryPolicy;
    read: Read;
    definitionRead?: GitHubGraphQLTransport;
    signal: AbortSignal | undefined;
    now: () => string;
}
export interface HistorySlice {
    input: StageHistoryRead;
    cache: StageHistoryCache;
    remaining: number;
    issues: SnapshotIssue[];
}
//# sourceMappingURL=stage-history-types.d.ts.map