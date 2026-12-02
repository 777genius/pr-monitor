import type { RepositoryBoardShippingRun, RepositoryBoardSnapshot } from "../models/repository-board.js";
import type { Span } from "./upstream/src/model.js";
/** Split only explicitly configured jobs or exact provider job→deployment relations; never a generic green run. */
export declare function shippingSpans(item: RepositoryBoardShippingRun, board: RepositoryBoardSnapshot): Span[];
//# sourceMappingURL=shipping-span.d.ts.map