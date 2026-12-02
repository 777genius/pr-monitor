import type { RepositoryBoardSnapshot } from "../../../models/repository-board.js";
import type { Accuracy, Snapshot } from "../src/model.js";
/** Pinned upstream math plus exact native evidence identities and display acknowledgement. */
export declare const ACCURACY_ALGORITHM = "inflight-55f9859-observed-v1";
export declare const RECORD_EVERY_MS: number;
export declare const SCORE_WINDOW_MS: number;
export declare const MAX_ESTIMATES = 20000;
/** Native 30-second polling: three missed polls and one additional minute. */
export declare const GITHUB_STALE_MS = 150000;
export interface AccuracyGeneration {
    readonly generation: string;
    readonly effectiveAt: number;
    readonly algorithm: string;
}
export interface DisplayedProjection extends AccuracyGeneration {
    readonly displayedAt: number;
    readonly prs: readonly number[];
}
export interface AccuracyFrame extends AccuracyGeneration {
    readonly board: RepositoryBoardSnapshot;
    /** Only the host-owned configured target may supply this identity. */
    readonly target: {
        readonly key: string;
        readonly environment: string;
    } | null;
}
export interface Estimate extends AccuracyGeneration {
    readonly displayedAt: number;
    readonly kind: keyof Accuracy;
    readonly key: string;
    readonly repositoryId: string;
    readonly headSha: string;
    readonly runKey: string | null;
    readonly target: string | null;
    readonly pr: number;
    readonly at: number;
    readonly predicted: number;
}
export interface EstimateLog {
    readonly version: 1;
    readonly lastWallAt: number;
    readonly open: readonly Estimate[];
    readonly scored: readonly (Estimate & {
        readonly actual: number;
    })[];
    /** Includes resolved/void samples, preventing rapid replay after restart. */
    readonly sampled: readonly {
        readonly key: string;
        readonly at: number;
    }[];
}
export interface AccuracyProjection {
    readonly frame: AccuracyFrame;
    readonly snapshot: Snapshot;
    readonly now: number;
}
//# sourceMappingURL=accuracy-types.d.ts.map