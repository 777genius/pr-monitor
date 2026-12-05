import type { RepositoryBoardReadRequest, RepositoryBoardSnapshot } from "@pr-monitor/core";
import type { BoardCiContext, BoardCiState } from "./board-ci-types.js";
import { boundedCi } from "./board-ci-state.js";
import { readStageHistory } from "./stage-history.js";
import { timestamp } from "./validation.js";

export async function attachStageHistory(
  board: RepositoryBoardSnapshot,
  request: RepositoryBoardReadRequest,
  context: BoardCiContext,
  state: BoardCiState,
): Promise<RepositoryBoardSnapshot> {
  request.signal?.throwIfAborted();
  const history =
    context.historyRead && request.stageHistory
      ? await readStageHistory(
          {
            board,
            policy: request.stageHistory,
            read: context.historyRead,
            ...(context.definitionRead ? { definitionRead: context.definitionRead } : {}),
            signal: request.signal,
            now: context.reader.now,
          },
          state.stageHistory,
        )
      : undefined;
  if (history) {
    state.stageHistory = history.cache;
  }
  context.save(boundedCi(state));
  return {
    ...board,
    ...(history ? { stageHistory: history.evidence } : {}),
    generatedAt: timestamp(context.reader.now()),
    issues: [...board.issues, ...(history?.issues ?? [])],
  };
}
