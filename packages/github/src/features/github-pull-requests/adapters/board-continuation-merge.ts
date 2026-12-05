import type { BoardContext, BoardState, BoardCursor, Continuation } from "./board-context.js";
import { issue } from "./board-values.js";
import { mapReviewThreads, mapTimeline } from "./board-details-mapping.js";
import { hasText } from "./validation.js";

function mergeReviews(
  context: BoardContext,
  state: BoardState,
  result: Continuation,
  nextCursor: BoardCursor,
): void {
  const { maxReviewPages } = context;
  const existing = state.inventory.get(result.id)!;
  const page = mapReviewThreads(result.node!.reviewThreads);
  const merged = new Map(existing.reviewThreads.map((thread) => [thread.id, thread]));
  for (const thread of page.items) {
    const previous = merged.get(thread.id);
    merged.set(
      thread.id,
      previous
        ? {
            ...previous,
            ...thread,
            comments: [
              ...new Map(
                [...previous.comments, ...thread.comments].map((comment) => [comment.id, comment]),
              ).values(),
            ],
            commentsComplete: previous.commentsComplete && thread.commentsComplete,
          }
        : thread,
    );
  }
  const reviewThreads = [...merged.values()];
  const threadsComplete =
    nextCursor.trustworthy &&
    !page.hasNextPage &&
    page.count !== null &&
    page.count === reviewThreads.length;
  state.inventory.set(result.id, {
    ...state.inventory.get(result.id)!,
    reviewThreads,
    reviewThreadCount: page.count ?? existing.reviewThreadCount,
    reviewThreadsComplete:
      threadsComplete && reviewThreads.every((thread) => thread.commentsComplete),
  });
  nextCursor.reviewAfter = threadsComplete ? null : page.endCursor;
  nextCursor.reviewPages += 1;
  if (
    !threadsComplete &&
    (!hasText(page.endCursor) ||
      page.endCursor === result.cursor.reviewAfter ||
      nextCursor.reviewPages >= maxReviewPages)
  ) {
    state.detailCoverage.reviews = "partial";
    nextCursor.reviewAfter = null;
    state.issues.push(
      issue(
        "reviews",
        "truncated",
        "Review thread pagination reached its safe limit or did not advance.",
      ),
    );
  }
}

function mergeTimeline(
  context: BoardContext,
  state: BoardState,
  result: Continuation,
  nextCursor: BoardCursor,
): void {
  const { maxTimelinePages } = context;
  const existing = state.inventory.get(result.id)!;
  const page = mapTimeline(result.node!.timelineItems);
  const merged = new Map(existing.timeline.map((event) => [event.id, event]));
  for (const event of page.items) {
    merged.set(event.id, event);
  }
  const timeline = [...merged.values()].toSorted(
    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
  );
  state.inventory.set(result.id, {
    ...state.inventory.get(result.id)!,
    timeline,
    timelineComplete: nextCursor.trustworthy && page.complete,
  });
  nextCursor.timelineBefore = page.complete ? null : page.startCursor;
  nextCursor.timelinePages += 1;
  if (
    !page.complete &&
    (!hasText(page.startCursor) ||
      page.startCursor === result.cursor.timelineBefore ||
      nextCursor.timelinePages >= maxTimelinePages)
  ) {
    state.detailCoverage.timeline = "partial";
    nextCursor.timelineBefore = null;
    state.issues.push(
      issue(
        "timeline",
        "truncated",
        "Timeline pagination reached its safe limit or did not advance.",
      ),
    );
  }
}

export function applyContinuation(
  context: BoardContext,
  state: BoardState,
  result: Continuation,
): void {
  const existing = state.inventory.get(result.id);
  if (!existing) {
    return;
  }
  const nextCursor = { ...result.cursor };
  if (result.hasErrors) {
    nextCursor.trustworthy = false;
    state.detailCoverage.reviews = "partial";
    state.detailCoverage.timeline = "partial";
    state.inventory.set(result.id, {
      ...existing,
      reviewThreadsComplete: false,
      timelineComplete: false,
    });
    state.issues.push(
      issue("reviews", "unknown", "Some review or timeline continuation pages could not be read."),
    );
  }
  if (!result.includeReview && hasText(result.cursor.reviewAfter)) {
    state.detailCoverage.reviews = "partial";
    nextCursor.reviewAfter = null;
    state.issues.push(
      issue("reviews", "truncated", "Review thread pagination reached its configured page limit."),
    );
  }
  if (!result.includeTimeline && hasText(result.cursor.timelineBefore)) {
    state.detailCoverage.timeline = "partial";
    nextCursor.timelineBefore = null;
    state.issues.push(
      issue("timeline", "truncated", "Timeline pagination reached its configured page limit."),
    );
  }
  if (result.node && result.includeReview) {
    mergeReviews(context, state, result, nextCursor);
  }
  if (result.node && result.includeTimeline) {
    mergeTimeline(context, state, result, nextCursor);
  }
  if (!result.node && (result.includeReview || result.includeTimeline)) {
    state.detailCoverage.metadata = "partial";
    state.detailCoverage.reviews = "partial";
    state.detailCoverage.timeline = "partial";
    nextCursor.reviewAfter = null;
    nextCursor.timelineBefore = null;
  }
  state.cursors.set(result.id, nextCursor);
}
