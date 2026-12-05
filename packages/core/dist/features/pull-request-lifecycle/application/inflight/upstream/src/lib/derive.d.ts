import type { Pr, Snapshot } from "../model.js";
import type { Row, StackInfo } from "./derive-types.js";
export declare const STACK_HUES: number[];
export declare function stacks(prs: Pr[]): Map<number, StackInfo>;
export declare function buildRows(snap: Snapshot, now: number): Row[];
export declare const FIT_MIN_PAST: number;
export declare const FIT_MIN_FUTURE: number;
export declare const FIT_MAX_PAST: number;
export declare const FIT_MARGIN = 0.02;
export declare function fitWindow(rows: Row[], now: number): {
    from: number;
    to: number;
};
export type { Tone, StatusKind, Status, ForecastSegment, Forecast, StackInfo, Row, SectionKey, Group, GroupBy, OrderBy, SummaryPr, Summary, Deploy, } from "./derive-types.js";
export { runningSpan, lastSpanOf, shortJob, failedLanes } from "./span-selection.js";
export { forecast } from "./forecast.js";
export { status } from "./status.js";
export { GROUP_LABEL, ORDER_LABEL, groupRows } from "./groups.js";
export { summarize, deploys } from "./summary.js";
export type { StatusContext } from "./status-context.js";
//# sourceMappingURL=derive.d.ts.map