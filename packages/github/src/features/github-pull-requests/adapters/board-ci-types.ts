import type { StageHistoryCache } from "./stage-history-types.js";
import type { BoardRunHistory } from "./board-ci-history.js";
import type { PendingBoardRuns } from "./board-ci-pending.js";
import type {
  RepositoryBoardPullRequest,
  RepositoryBoardReadRequest,
  RepositoryBoardSnapshot,
  RepositoryBoardReader,
  SnapshotIssue,
} from "@pr-monitor/core";
import type { ReaderContext } from "./reader-context.js";
import type { Read } from "./request-client.js";
import type { GitHubGraphQLTransport } from "./transport.js";
import type { BoardHistoryAccess } from "./history-access.js";

export type BoardCi = NonNullable<RepositoryBoardPullRequest["ci"]>;

export interface BoardCiTarget {
  ci: BoardCi | null;
  issues: readonly SnapshotIssue[];
  queue?: RepositoryBoardPullRequest["queue"];
  reconciledRuns?: NonNullable<BoardCi["history"]>;
}

export interface BoardCiState {
  repositoryId: string;
  observed: Map<string, BoardCi>;
  visited: Map<string, number>;
  stageHistory?: StageHistoryCache;
  runHistory: BoardRunHistory;
  pendingRuns: PendingBoardRuns;
}

export const boardCiKey = (pr: RepositoryBoardPullRequest): string =>
  JSON.stringify([
    pr.nodeId,
    pr.number,
    pr.state,
    pr.headRepositoryId,
    pr.headSha,
    pr.baseBranch,
    pr.mergeCommitSha,
  ]);

export interface BoardCiContext {
  inventory: RepositoryBoardReader;
  reader: ReaderContext;
  verifyRead: Read;
  queueRead: GitHubGraphQLTransport | undefined;
  definitionRead: GitHubGraphQLTransport | undefined;
  shippingRead: GitHubGraphQLTransport | undefined;
  historyRead: Read | undefined;
  previous: BoardCiState | undefined;
  history?: BoardHistoryAccess;
  save: (state: BoardCiState) => void;
}

export interface BoardCiRead {
  request: RepositoryBoardReadRequest;
  board: RepositoryBoardSnapshot;
  prefix: string;
  reader: ReaderContext;
  verifyRead: Read;
  queueRead: GitHubGraphQLTransport | undefined;
  definitionRead: GitHubGraphQLTransport | undefined;
}
