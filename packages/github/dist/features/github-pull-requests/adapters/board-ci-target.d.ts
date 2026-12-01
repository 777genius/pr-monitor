import type { RepositoryBoardPullRequest, ReaderResult } from "@pr-monitor/core";
import type { BoardCiRead, BoardCiTarget } from "./board-ci-types.js";
import type { PendingBoardRuns } from "./board-ci-pending.js";
export declare function readTargetCi(pr: RepositoryBoardPullRequest, targetSha: string, input: BoardCiRead, pending?: PendingBoardRuns): Promise<ReaderResult<BoardCiTarget>>;
//# sourceMappingURL=board-ci-target.d.ts.map