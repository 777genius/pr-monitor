import type {
  RepositoryBoardReadRequest,
  RepositoryBoardSnapshot,
  SnapshotIssue,
} from "@pr-monitor/core";
import type { GitHubReaderOptions } from "./transport.js";
import type { BoardCiState } from "./board-ci-types.js";
import { historyPolicy } from "./stage-history-policy.js";
import { parseGitHubHistoryCheckpoint } from "./history-checkpoint.js";
import { restoreHistory } from "./history-restoration.js";
import { serializeHistory } from "./history-serialization.js";
import { issue } from "./board-values.js";

export interface BoardHistoryAccess {
  readonly restore: (
    board: RepositoryBoardSnapshot,
  ) => Promise<{ state: BoardCiState | undefined; issues: SnapshotIssue[] }>;
  readonly stage: (board: RepositoryBoardSnapshot, state: BoardCiState) => Promise<SnapshotIssue[]>;
}

const unavailable = () =>
  issue("workflows", "unknown", "Historical CI persistence is unavailable; continuity is partial.");

export function createHistoryAccess(
  options: GitHubReaderOptions,
  request: RepositoryBoardReadRequest,
  current: () => boolean,
): BoardHistoryAccess | undefined {
  const store = options.history;
  if (!store) {
    return undefined;
  }
  const scope = (board: RepositoryBoardSnapshot) => ({
    repositoryId: board.repositoryId,
    policyKey: JSON.stringify([
      1,
      board.defaultBranch,
      request.includeDeployments === true,
      options.observeDeployments === true,
      request.stageHistory === undefined ? null : historyPolicy(request.stageHistory),
      options.maxPages ?? 3,
      options.maxRuns ?? 4,
      options.maxAttempts ?? 2,
    ]),
  });
  return {
    async restore(board) {
      try {
        request.signal?.throwIfAborted();
        const identity = scope(board);
        const value = await store.load(identity, request.signal);
        request.signal?.throwIfAborted();
        if (!current() || value === null) {
          return { state: undefined, issues: [] };
        }
        const checkpoint = parseGitHubHistoryCheckpoint(value, identity, board.generatedAt);
        return checkpoint
          ? { state: restoreHistory(checkpoint, board, request), issues: [] }
          : { state: undefined, issues: [unavailable()] };
      } catch {
        request.signal?.throwIfAborted();
        return { state: undefined, issues: [unavailable()] };
      }
    },
    async stage(board, state) {
      try {
        request.signal?.throwIfAborted();
        if (current()) {
          const identity = scope(board);
          await store.stage(identity, serializeHistory(state, board, identity), request.signal);
        }
        request.signal?.throwIfAborted();
        return [];
      } catch {
        request.signal?.throwIfAborted();
        return [unavailable()];
      }
    },
  };
}
