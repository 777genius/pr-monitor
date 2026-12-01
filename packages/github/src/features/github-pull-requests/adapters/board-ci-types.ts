import type {
  RepositoryBoardPullRequest,
  RepositoryBoardReadRequest,
  RepositoryBoardSnapshot,
  RepositoryBoardReader,
} from "@pr-monitor/core";
import type { ReaderContext } from "./reader-context.js";
import type { Read } from "./request-client.js";

export type BoardCi = NonNullable<RepositoryBoardPullRequest["ci"]>;

export interface BoardCiState {
  repositoryId: string;
  observed: Map<string, BoardCi>;
  visited: Map<string, number>;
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
  previous: BoardCiState | undefined;
  save: (state: BoardCiState) => void;
}

export interface BoardCiRead {
  request: RepositoryBoardReadRequest;
  board: RepositoryBoardSnapshot;
  prefix: string;
  reader: ReaderContext;
  verifyRead: Read;
}
