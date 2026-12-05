import type { RepositoryBoardPullRequest, RepositoryBoardSnapshot } from "../models/repository-board.js";
import type { WorkflowRun } from "../models/snapshot.js";
import type { Span } from "./upstream/src/model.js";
export declare function runSpan(run: WorkflowRun, pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot, current: boolean): Span | null;
export declare function projectRunSpan(run: WorkflowRun, board: RepositoryBoardSnapshot, selection: {
    kind: "checks" | "queue" | "verify";
    current: boolean;
}): Span | null;
//# sourceMappingURL=repository-board-span.d.ts.map