import type { RepositoryBoardPullRequest, RepositoryBoardSnapshot } from "@pr-monitor/core";
import type { BoardRunHistory } from "./board-ci-history.js";
import type { BoardCi } from "./board-ci-types.js";
export type KnownBoardRun = NonNullable<BoardCi["history"]>[number];
export interface PendingBoardRun {
    readonly observation: KnownBoardRun;
    readonly observedAt: number;
    readonly checkedAt: number;
}
export type PendingBoardRuns = Map<string, PendingBoardRun>;
export declare function knownRunKey(item: KnownBoardRun): string;
export declare function retainPendingRuns(previous: PendingBoardRuns | undefined, board: RepositoryBoardSnapshot): PendingBoardRuns;
/** Called only after the current PR/queue identity fence admitted these source observations. */
export declare function rememberPendingRuns(pr: RepositoryBoardPullRequest, ci: BoardCi, pending: PendingBoardRuns, repositoryId: string): void;
/** Reconciled completions never enter current-head runs or readiness checks. */
export declare function rememberReconciledRuns(reconciled: readonly KnownBoardRun[], history: BoardRunHistory, pending: PendingBoardRuns): void;
export declare function oldPendingRuns(pr: RepositoryBoardPullRequest, pending: PendingBoardRuns): [string, PendingBoardRun][];
//# sourceMappingURL=board-ci-pending.d.ts.map