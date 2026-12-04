import type { Accuracy } from "../src/model.js";
import type { AccuracyFrame, DisplayedProjection, EstimateLog } from "./accuracy-types.js";
/** Pure collector/accuracy.ts adaptation; persistence/display authority belong to the host. */
export declare const emptyLog: () => EstimateLog;
export declare function track(log: EstimateLog, frame: AccuracyFrame, now: number, displayed?: DisplayedProjection): {
    log: EstimateLog;
    accuracy: Accuracy;
};
//# sourceMappingURL=accuracy.d.ts.map