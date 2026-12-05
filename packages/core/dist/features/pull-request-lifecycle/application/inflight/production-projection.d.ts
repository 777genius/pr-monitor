import type { RepositoryBoardSnapshot } from "../models/repository-board.js";
import type { Pr, Registry, Snapshot } from "./upstream/src/model.js";
/** Admit the selected target's exact commit or a provider-proven included merge. No live time is inferred. */
export declare function projectProduction(board: RepositoryBoardSnapshot, prs: Pr[]): Registry;
/**
 * Expire only native observations; upstream fixture snapshots retain historical
 * semantics. The renderer's timeline stays at the last snapshot's clock.
 * Keep the observed commit/digest as historical evidence, not a current claim.
 */
export declare function expireProductionObservation(snapshot: Snapshot, wall: number): Snapshot;
//# sourceMappingURL=production-projection.d.ts.map