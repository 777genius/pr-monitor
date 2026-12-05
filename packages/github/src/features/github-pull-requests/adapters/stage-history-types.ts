import type {
  Coverage,
  RepositoryBoardSnapshot,
  RepositoryBoardStageHistoryPolicy,
  SnapshotIssue,
  WorkflowRun,
} from "@pr-monitor/core";
import type { Read } from "./request-client.js";
import type { GitHubGraphQLTransport } from "./transport.js";

export const HISTORY_WINDOW_MS = 7 * 24 * 60 * 60_000;
export const HISTORY_TTL_MS = 60 * 60_000;
export const HISTORY_SLICE_CALLS = 8;
export const HISTORY_MAX_PAGES = 4;
export const HISTORY_MAX_RUNS = 100;
export const HISTORY_MAX_PUSHES = 25;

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
