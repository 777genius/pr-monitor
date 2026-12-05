import type { RepositoryBoardReader } from "@pr-monitor/core";
import type { BoardCiContext } from "./board-ci-types.js";
/** Bounded fair slices within one grant. Retained terminal attempts are history only. */
export declare function readBoardCi(request: Parameters<RepositoryBoardReader["read"]>[0], context: BoardCiContext): ReturnType<RepositoryBoardReader["read"]>;
//# sourceMappingURL=board-ci.d.ts.map