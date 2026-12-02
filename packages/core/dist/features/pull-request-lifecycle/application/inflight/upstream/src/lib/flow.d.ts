import type { Span, WorkflowJob } from "../model.js";
import type { Flow, Progress, Estimate } from "./flow-types.js";
export declare const UNKNOWN_JOB_MS = 60000;
export declare function progressOf(flow: Flow): Progress;
export declare function estimateEnd(flow: Flow, now: number): Estimate;
export declare function buildFlow(span: Span, workflow: WorkflowJob[], jobDurations: Record<string, number[]>, now: number): Flow;
export type { Flow, FlowNode, FlowEdge, NodeStatus, Progress, Estimate } from "./flow-types.js";
export { remainingFor, typicalOf } from "./flow-statistics.js";
//# sourceMappingURL=flow.d.ts.map