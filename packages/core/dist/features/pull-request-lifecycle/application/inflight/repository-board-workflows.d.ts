import type { RepositoryBoardPullRequest, RepositoryBoardSnapshot } from "../models/repository-board.js";
import type { Pr as InflightPr, Span } from "./upstream/src/model.js";
export declare function ciSpans(pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot): Span[];
export declare function readyEvidence(pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot, spans: Span[]): {
    ready: boolean;
    start: string | null;
};
export declare function workflowReports(pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot): NonNullable<InflightPr["workflowReports"]>;
//# sourceMappingURL=repository-board-workflows.d.ts.map