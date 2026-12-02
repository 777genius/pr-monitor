import type { Conclusion, ExecutionStatus, WorkflowRun } from "../models/snapshot.js";
import type { Outcome, Lane } from "./upstream/src/model.js";
export declare function completedRunEnd(run: WorkflowRun, startMs: number, wall: number): string | null;
export declare function projectLane(job: WorkflowRun["jobs"][number], wall: number): Lane[];
export declare function trainingEligible(run: WorkflowRun, lanes: Lane[]): boolean;
export declare function outcome(status: ExecutionStatus, conclusion: Conclusion | null): Outcome | null;
//# sourceMappingURL=workflow-timing.d.ts.map