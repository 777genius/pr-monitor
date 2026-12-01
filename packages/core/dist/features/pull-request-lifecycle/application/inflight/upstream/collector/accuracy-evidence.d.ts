import type { Snapshot } from "../src/model.js";
import type { AccuracyFrame, AccuracyProjection, DisplayedProjection, Estimate } from "./accuracy-types.js";
export declare function projectionOf(frame: AccuracyFrame, now: number): AccuracyProjection | null;
export declare function githubCurrent(snap: Pick<Snapshot, "sources">, now: number): boolean;
export declare function isDisplayedProjection(value: DisplayedProjection, frame: AccuracyFrame, now: number): boolean;
/** Resolve exact native evidence with the upstream success/void/pending distinction. */
export declare function outcomeOf(estimate: Estimate, projection: AccuracyProjection): number | "void" | "pending";
//# sourceMappingURL=accuracy-evidence.d.ts.map