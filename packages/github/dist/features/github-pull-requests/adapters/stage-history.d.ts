import type { RepositoryBoardStageHistory } from "@pr-monitor/core";
import { type StageHistoryCache, type StageHistoryRead } from "./stage-history-types.js";
export declare function readStageHistory(input: StageHistoryRead, previous: StageHistoryCache | undefined): Promise<{
    evidence: RepositoryBoardStageHistory;
    cache: StageHistoryCache;
    issues: import("@pr-monitor/core").SnapshotIssue[];
}>;
//# sourceMappingURL=stage-history.d.ts.map