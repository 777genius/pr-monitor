import type { Pr } from "../model.js";
export declare const SPLIT_WINDOW_MS: number;
export type Bucket = "ready" | "checks" | "queue" | "red" | "shipping";
export declare const BUCKET_LABEL: Record<Bucket, string>;
/** The same, short enough for the top bar. */
export declare const BUCKET_SHORT: Record<Bucket, string>;
export declare const BUCKET_FILL: Record<Bucket, string>;
export interface TimeSplit {
    totalMs: number;
    parts: Array<{
        bucket: Bucket;
        ms: number;
        share: number;
    }>;
}
/**
 * Where PR time went over the last day, summed over every PR: each stage's time, plus the time a PR sat red between a
 * failed run and its next one. Parallel PRs add up, so the total is PR-hours, not wall-clock hours.
 */
export declare function timeSplit(prs: Pr[], now: number): TimeSplit;
//# sourceMappingURL=time-split.d.ts.map