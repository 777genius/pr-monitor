import type { RepositoryBoardSnapshot } from "../models/repository-board.js";
import type { Snapshot as InflightSnapshot } from "./upstream/src/model.js";
/**
 * Bridges the currently available repository inventory into the original board model.
 * Missing workflow, production and agent evidence stays explicitly unavailable; no fake CI
 * spans, deployment times, agents or calibrated estimates are synthesized.
 */
export declare function projectRepositoryBoardToInflight(board: RepositoryBoardSnapshot): InflightSnapshot;
//# sourceMappingURL=repository-board-projection.d.ts.map