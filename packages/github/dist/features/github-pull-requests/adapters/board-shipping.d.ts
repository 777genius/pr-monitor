import type { RepositoryBoardReadRequest, RepositoryBoardSnapshot } from "@pr-monitor/core";
import type { BoardCiContext } from "./board-ci-types.js";
/** Optional shipping reads run last and consume the existing shared budgets; they reserve no inventory/detail slots. */
export declare function attachShipping(board: RepositoryBoardSnapshot, request: RepositoryBoardReadRequest, context: BoardCiContext): Promise<RepositoryBoardSnapshot>;
//# sourceMappingURL=board-shipping.d.ts.map