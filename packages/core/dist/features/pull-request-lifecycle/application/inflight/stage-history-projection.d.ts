import type { RepositoryBoardSnapshot } from "../models/repository-board.js";
import type { Span, StageMedians } from "./upstream/src/model.js";
import type { StageHistoryCohort, StageHistoryEvidence } from "./upstream/src/lib/history-evidence.js";
export declare function projectStageHistory(board: RepositoryBoardSnapshot): {
    spans: Span[];
    evidence: StageHistoryEvidence;
    medians: StageMedians;
    p90: StageMedians;
};
export declare function stageHistoryFor(span: Span, evidence: StageHistoryEvidence): StageHistoryCohort | undefined;
//# sourceMappingURL=stage-history-projection.d.ts.map