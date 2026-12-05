import type { RepositoryBoardPullRequest, RepositoryBoardSnapshot } from "../models/repository-board.js";
import type { Pr as InflightPr } from "./upstream/src/model.js";
export declare function localBranch(pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot): InflightPr["local"];
export declare function observedWorktrees(board: RepositoryBoardSnapshot): NonNullable<RepositoryBoardSnapshot["localWorktrees"]>;
export declare function hasLocalAgentEvidence(board: RepositoryBoardSnapshot): boolean;
export declare function latestLocalObservationAt(board: RepositoryBoardSnapshot): string;
export declare function localAgentCoverage(board: RepositoryBoardSnapshot, hasEvidence: boolean): "complete" | "partial" | "unavailable";
//# sourceMappingURL=repository-board-local.d.ts.map