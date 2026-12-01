import { issue } from "./board-values.js";
import type { RepositoryBoardReader } from "@pr-monitor/core";
import type { BoardCi, BoardCiContext, BoardCiRead } from "./board-ci-types.js";
import { boardCiKey } from "./board-ci-types.js";
import { selectCiTargets, boundedCi, attachCi } from "./board-ci-state.js";
import { readTargetCi } from "./board-ci-target.js";
import { truncated } from "./pagination.js";
import { timestamp, hasText } from "./validation.js";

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
  };
  const { state, targets, candidateCount } = selectCiTargets(board, context.previous);
  const enriched = new Map<number, BoardCi>();
  const issues = [...board.issues];
  if (targets.length < candidateCount) {
    issues.push(truncated("workflows"));
  }
  for (const pr of targets) {
    request.signal?.throwIfAborted();
    state.visited.set(boardCiKey(pr), Date.parse(timestamp(context.reader.now())));
    const targetSha = pr.state === "merged" ? pr.mergeCommitSha : pr.headSha;
    if (!hasText(targetSha) || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(targetSha)) {
      issues.push(issue("head", "invalid_response", "The PR head could not be verified."));
      continue;
    }
    const target = await readTargetCi(pr, targetSha, input);
    if (!target.ok) {
      return target;
    }
    issues.push(...target.value.issues);
    const ci = target.value.ci;
    if (!ci) {
      state.observed.delete(boardCiKey(pr));
      continue;
    }
    enriched.set(pr.number, ci);
    state.observed.set(boardCiKey(pr), ci);
    state.visited.set(boardCiKey(pr), Date.parse(ci.observedAt ?? board.generatedAt));
  }
  request.signal?.throwIfAborted();
  context.save(boundedCi(state));
  return {
    ok: true,
    value: {
      ...board,
      generatedAt: timestamp(context.reader.now()),
      pullRequests: board.pullRequests.map((pr) => attachCi(pr, enriched, state.observed)),
      issues,
    },
  };
}
