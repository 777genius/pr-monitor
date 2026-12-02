import type { RepositoryBoardPullRequest, RepositoryBoardSnapshot } from "../models/repository-board.js";
import type { Span } from "./upstream/src/model.js";
export declare function historicalCiSpans(pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot): Span[];
/** Queue identity is from the provider entry, not from enqueue markers or branch patterns. */
export declare function queueCiSpans(pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot): Span[];
//# sourceMappingURL=repository-board-run-history.d.ts.map