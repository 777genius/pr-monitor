import type { RepositoryBoardPullRequest, RepositoryBoardSnapshot } from "@pr-monitor/core";
import type { BoardCi } from "./board-ci-types.js";
type History = NonNullable<BoardCi["history"]>;
export type BoardRunHistory = Map<string, History>;
export declare function retainRunHistory(previous: BoardRunHistory | undefined, board: RepositoryBoardSnapshot): BoardRunHistory;
/** Only facts previously admitted by the current-head/queue reader survive an epoch change. */
export declare function rememberRunHistory(pr: RepositoryBoardPullRequest, ci: BoardCi, history: BoardRunHistory): void;
export declare function withRunHistory(pr: RepositoryBoardPullRequest, history: BoardRunHistory): RepositoryBoardPullRequest;
export {};
//# sourceMappingURL=board-ci-history.d.ts.map