import { attachStageHistory } from "./board-ci-stage-history.js";
import { attachShipping } from "./board-shipping.js";
import { issue } from "./board-values.js";
import type {
  RepositoryBoardReader,
  RepositoryBoardPullRequest,
  RepositoryBoardSnapshot,
  SnapshotIssue,
} from "@pr-monitor/core";
import type {
  BoardCi,
  BoardCiContext,
  BoardCiRead,
  BoardCiState,
  BoardCiTarget,
} from "./board-ci-types.js";
import { boardCiKey } from "./board-ci-types.js";
import { selectCiTargets, attachCi } from "./board-ci-state.js";
import { readTargetCi } from "./board-ci-target.js";
import { truncated } from "./pagination.js";
import { timestamp, hasText } from "./validation.js";
import { rememberRunHistory, retainRunHistory, withRunHistory } from "./board-ci-history.js";
import { rememberPendingRuns, rememberReconciledRuns } from "./board-ci-pending.js";

interface BoardSlice {
  state: BoardCiState;
  enriched: Map<number, BoardCi>;
  queues: Map<number, RepositoryBoardPullRequest["queue"]>;
  issues: SnapshotIssue[];
  board: RepositoryBoardSnapshot;
}

function acceptTarget(pr: RepositoryBoardPullRequest, target: BoardCiTarget, slice: BoardSlice) {
  const { state } = slice;
  slice.issues.push(...target.issues);
  if (target.queue !== undefined) {
    slice.queues.set(pr.number, target.queue);
  }
  const ci = target.ci;
  if (!ci) {
    state.observed.delete(boardCiKey(pr));
    return;
  }
  slice.enriched.set(pr.number, ci);
  if (ci.coverage !== "unavailable") {
    state.observed.set(boardCiKey(pr), ci);
  }
  rememberRunHistory(pr, ci, state.runHistory);
  rememberReconciledRuns(target.reconciledRuns ?? [], state.runHistory, state.pendingRuns);
  rememberPendingRuns(pr, ci, state.pendingRuns, slice.board.repositoryId);
  state.visited.set(boardCiKey(pr), Date.parse(ci.observedAt ?? slice.board.generatedAt));
}

function observedBoard(slice: BoardSlice, observedAt: string): RepositoryBoardSnapshot {
  const { board, state, queues, enriched, issues } = slice;
  const value = { ...board, generatedAt: observedAt };
  state.runHistory = retainRunHistory(state.runHistory, value);
  return {
    ...value,
    pullRequests: board.pullRequests.map((pr) => {
      const current = queues.has(pr.number) ? { ...pr, queue: queues.get(pr.number)! } : pr;
      return withRunHistory(attachCi(current, enriched, state.observed), state.runHistory);
    }),
    issues,
  };
}

/** Bounded fair slices within one grant. Retained terminal attempts are history only. */
export async function readBoardCi(
  request: Parameters<RepositoryBoardReader["read"]>[0],
  context: BoardCiContext,
): ReturnType<RepositoryBoardReader["read"]> {
  const result = await context.inventory.read(request);
  if (!result.ok) {
    return result;
  }
  const board = result.value;
  const input: BoardCiRead = {
    request,
    board,
    prefix: `/repos/${request.repository.owner}/${request.repository.repo}`,
    reader: context.reader,
    verifyRead: context.verifyRead,
    queueRead: context.queueRead,
    definitionRead: context.definitionRead,
  };
  const previous =
    context.previous?.repositoryId === board.repositoryId ? context.previous : undefined;
  const restored = previous === undefined ? await context.history?.restore(board) : undefined;
  const { state, targets, candidateCount } = selectCiTargets(board, previous ?? restored?.state);
  const slice: BoardSlice = {
    board,
    state,
    enriched: new Map(),
    queues: new Map(),
    issues: [...board.issues, ...(restored?.issues ?? [])],
  };
  if (targets.length < candidateCount) {
    slice.issues.push(truncated("workflows"));
  }
  for (const pr of targets) {
    request.signal?.throwIfAborted();
    state.visited.set(boardCiKey(pr), Date.parse(timestamp(context.reader.now())));
    const targetSha = pr.state === "merged" ? pr.mergeCommitSha : pr.headSha;
    if (!hasText(targetSha) || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(targetSha)) {
      slice.issues.push(issue("head", "invalid_response", "The PR head could not be verified."));
      continue;
    }
    const target = await readTargetCi(pr, targetSha, input, state.pendingRuns);
    if (!target.ok) {
      return target;
    }
    acceptTarget(pr, target.value, slice);
  }
  const value = observedBoard(slice, timestamp(context.reader.now()));
  const withHistory = await attachStageHistory(value, request, context, state);
  const complete = await attachShipping(withHistory, request, context);
  const issues = (await context.history?.stage(complete, state)) ?? [];
  return { ok: true, value: { ...complete, issues: [...complete.issues, ...issues] } };
}
