import type { CSSProperties } from "react";
import type { ForecastSegment } from "../lib/derive.js";
import { type Scale } from "../lib/time.js";
import type { Pr, Span } from "../model.js";
/** Master's build and the deploy after it are one wait to the eye, "until live": draw them as one part. */
export declare function projectionParts(segments: ForecastSegment[]): ForecastSegment[];
export declare function partLabels(f: ForecastSegment, first: boolean): string[];
/** An entry in the merge queue with no run building it: from when it joined, or its last green queue run, to now. */
export declare function queueWait(pr: Pr, now: number): {
    start: number;
    labels: string[];
} | null;
/** The width a label takes, the same measure fit() uses. */
export declare const labelRoom: (label: string | null) => number;
/** The longest label that fits the segment, or none. */
export declare function fit(candidates: string[], width: number): string | null;
export declare function labels(s: Span, now: number): string[];
export declare function spanStyle(span: Span, scale: Scale, now: number): CSSProperties & {
    width: number;
};
//# sourceMappingURL=track-segments.d.ts.map