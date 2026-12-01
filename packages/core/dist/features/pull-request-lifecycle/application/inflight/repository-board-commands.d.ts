import type { RepositoryBoardPullRequest, RepositoryBoardSnapshot, RepositoryBoardWorktreeObservation } from "../models/repository-board.js";
export declare function localAgentCommands(pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot, local: RepositoryBoardWorktreeObservation, trackingVerified: boolean): Array<{
    command: string;
    startedAt: string;
}>;
//# sourceMappingURL=repository-board-commands.d.ts.map