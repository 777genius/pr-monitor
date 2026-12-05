import type { BoardContext, BoardState, BoardCursor, Continuation } from "./board-context.js";
import { graphqlRoot, issue } from "./board-values.js";
import { rejectHttp } from "./errors.js";
import { record, timestamp, hasText } from "./validation.js";
import { applyContinuation } from "./board-continuation-merge.js";

async function readContinuation(
  context: BoardContext,
  state: BoardState,
  entry: [string, BoardCursor],
): Promise<Continuation> {
  const { request, graphql, now, maxReviewPages, maxTimelinePages } = context;
  const [id, cursor] = entry;
  const includeReview = cursor.reviewAfter !== null && cursor.reviewPages < maxReviewPages;
  const includeTimeline = cursor.timelineBefore !== null && cursor.timelinePages < maxTimelinePages;
  if (!includeReview && !includeTimeline) {
    return { id, cursor, includeReview, includeTimeline, node: null, hasErrors: false };
  }
  state.remainingCalls--;
  const response = await graphql({
    operation: "repository-board-continuation",
    variables: {
      id,
      reviewAfter: cursor.reviewAfter,
      timelineBefore: cursor.timelineBefore,
      includeReview,
      includeTimeline,
    },
    ...(request.signal ? { signal: request.signal } : {}),
  });
  if (response.status !== 200) {
    rejectHttp(response, timestamp(now()));
  }
  const root = graphqlRoot(response.body);
  const node = root.data.node;
  const nodePresent = Boolean(node);
  return {
    id,
    cursor,
    includeReview,
    includeTimeline,
    node: nodePresent ? record(node) : null,
    hasErrors: root.hasErrors,
  };
}

async function readRound(
  context: BoardContext,
  state: BoardState,
  pending: Array<[string, BoardCursor]>,
): Promise<void> {
  for (let offset = 0; state.remainingCalls > 0 && offset < pending.length; offset += 3) {
    const batch = pending.slice(offset, offset + Math.min(3, state.remainingCalls));
    const results = await Promise.all(
      batch.map((entry) => readContinuation(context, state, entry)),
    );
    for (const result of results) {
      applyContinuation(context, state, result);
    }
  }
}

export async function continueDetails(context: BoardContext, state: BoardState): Promise<void> {
  for (
    let round = 0;
    state.remainingCalls > 0 && round < Math.max(context.maxReviewPages, context.maxTimelinePages);
    round++
  ) {
    const pending = [...state.cursors.entries()].filter(
      ([, cursor]) => hasText(cursor.reviewAfter) || hasText(cursor.timelineBefore),
    );
    if (pending.length === 0) {
      break;
    }
    await readRound(context, state, pending);
  }
  if (
    state.remainingCalls === 0 &&
    [...state.cursors.values()].some(
      (cursor) => hasText(cursor.reviewAfter) || hasText(cursor.timelineBefore),
    )
  ) {
    state.issues.push(
      issue("repository", "truncated", "The repository GraphQL continuation budget was reached."),
    );
  }
}
