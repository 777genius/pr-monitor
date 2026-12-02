import type { RepositoryBoardPullRequest, RepositoryBoardSnapshot } from "../models/repository-board.js";
import type { Pr as InflightPr } from "./upstream/src/model.js";
/** A ready row is an observation of provider policy and complete current checks, not permission to merge.
 * No elapsed ready interval is invented when a status provider supplies no completion timestamp.
 */
export declare function mapPullRequest(pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot): InflightPr;
//# sourceMappingURL=repository-board-row.d.ts.map