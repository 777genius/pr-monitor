import type { WorkflowRun } from "@pr-monitor/core";
import type { HistorySlice } from "./stage-history-types.js";
export declare function eligibleHistoryRun(run: WorkflowRun, slice: HistorySlice): boolean;
export declare function historyRequest(slice: HistorySlice, path: string): Promise<import("./transport.js").GitHubResponse>;
/** Read immutable attempt/jobs before admitting timing; no updated_at duration fallback. */
export declare function readHistoryRun(listed: WorkflowRun, slice: HistorySlice): Promise<WorkflowRun | null>;
//# sourceMappingURL=stage-history-runs.d.ts.map