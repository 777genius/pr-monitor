import type { RepositoryBoardSnapshot } from "../models/repository-board.js";
import type { Pr } from "./upstream/src/model.js";
/** Preserve the upstream shared-shipper model, replacing temporal guesses with admitted immutable relations. */
export declare function projectShipping(board: RepositoryBoardSnapshot, prs: Pr[]): void;
//# sourceMappingURL=shipping-projection.d.ts.map