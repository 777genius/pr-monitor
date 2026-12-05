import type { RepositoryBoardPullRequest } from "@pr-monitor/core";
import {
  record,
  string,
  array,
  safeUrl,
  boolean,
  timestamp,
  sha,
  optionalTimestamp,
} from "./validation.js";
import { nullableString, nullableNumber } from "./board-values.js";

export function mapQueue(value: unknown): RepositoryBoardPullRequest["queue"] {
  if (value === null || value === undefined) {
    return null;
  }
  const row = record(value);
  const head =
    row.headCommit === null || row.headCommit === undefined ? null : record(row.headCommit);
  return {
    id: string(row.id, 256),
    position: nullableNumber(row.position),
    state: string(row.state, 64),
    estimatedTimeToMerge: nullableNumber(row.estimatedTimeToMerge),
    enqueuedAt: optionalTimestamp(row.enqueuedAt),
    headCommit: head
      ? { sha: sha(head.oid), repositoryId: string(record(head.repository).id, 256) }
      : null,
  };
}

export function mapReviewThreads(value: unknown): {
  readonly items: RepositoryBoardPullRequest["reviewThreads"];
  readonly count: number | null;
  readonly complete: boolean;
  readonly hasNextPage: boolean;
  readonly endCursor: string | null;
} {
  if (value === null || value === undefined) {
    return { items: [], count: null, complete: false, hasNextPage: false, endCursor: null };
  }
  const connection = record(value);
  const page = record(connection.pageInfo);
  const items = array(connection.nodes).map((node) => {
    const thread = record(node);
    const commentsConnection = record(thread.comments);
    const commentsPage = record(commentsConnection.pageInfo);
    const comments = array(commentsConnection.nodes).map((commentValue) => {
      const comment = record(commentValue);
      const author = comment.author === null ? null : record(comment.author);
      return {
        id: string(comment.id, 256),
        author: author ? string(author.login, 100) : "deleted-user",
        body: string(comment.body, 20_000),
        createdAt: timestamp(comment.createdAt),
        url: safeUrl(comment.url),
      };
    });
    const commentsComplete = commentsPage.hasNextPage === false;
    return {
      id: string(thread.id, 256),
      isResolved: boolean(thread.isResolved),
      isOutdated: boolean(thread.isOutdated),
      path: string(thread.path, 2048),
      line: nullableNumber(thread.line),
      comments,
      commentsComplete,
    };
  });
  const count = nullableNumber(connection.totalCount);
  const hasNextPage = page.hasNextPage === true;
  const complete =
    !hasNextPage &&
    count !== null &&
    count === items.length &&
    items.every((thread) => thread.commentsComplete);
  return { items, count, complete, hasNextPage, endCursor: nullableString(page.endCursor, 512) };
}

export function mapTimeline(value: unknown): {
  readonly items: RepositoryBoardPullRequest["timeline"];
  readonly complete: boolean;
  readonly startCursor: string | null;
} {
  if (value === null || value === undefined) {
    return { items: [], complete: false, startCursor: null };
  }
  const connection = record(value);
  const page = record(connection.pageInfo);
  const items = array(connection.nodes).map((eventValue) => {
    const event = record(eventValue);
    const type = string(event["__typename"], 128);
    const actor = event.actor === null || event.actor === undefined ? null : record(event.actor);
    const kind: RepositoryBoardPullRequest["timeline"][number]["kind"] =
      type === "AddedToMergeQueueEvent"
        ? "enqueued"
        : type === "RemovedFromMergeQueueEvent"
          ? "ejected"
          : type === "MergedEvent"
            ? "merged"
            : type === "ClosedEvent"
              ? "closed"
              : type === "HeadRefForcePushedEvent" || type === "HeadRefDeletedEvent"
                ? "head-updated"
                : type === "ReadyForReviewEvent"
                  ? "ready-for-review"
                  : type === "ConvertToDraftEvent"
                    ? "converted-to-draft"
                    : "unknown";
    const after =
      event.afterCommit === null || event.afterCommit === undefined
        ? null
        : record(event.afterCommit);
    return {
      id: string(event.id, 256),
      kind,
      createdAt: timestamp(event.createdAt),
      actor: actor ? nullableString(actor.login, 100) : null,
      commitSha: after ? nullableString(after.oid, 64) : null,
      ref: nullableString(event.headRefName, 512),
      reason: nullableString(event.reason, 512),
    };
  });
  return {
    items,
    complete: page.hasPreviousPage === false,
    startCursor: nullableString(page.startCursor, 512),
  };
}

export function mapDetails(
  pullRequest: RepositoryBoardPullRequest,
  value: unknown,
): {
  readonly value: RepositoryBoardPullRequest;
  readonly reviewComplete: boolean;
  readonly timelineComplete: boolean;
  readonly reviewAfter: string | null;
  readonly timelineBefore: string | null;
} {
  const row = record(value);
  const reviews = mapReviewThreads(row.reviewThreads);
  const timeline = mapTimeline(row.timelineItems);
  return {
    value: {
      ...pullRequest,
      queue: mapQueue(row.mergeQueueEntry),
      reviewThreads: reviews.items,
      reviewThreadCount: reviews.count,
      reviewThreadsComplete: reviews.complete,
      timeline: timeline.items,
      timelineComplete: timeline.complete,
    },
    reviewComplete: reviews.complete,
    timelineComplete: timeline.complete,
    reviewAfter: reviews.complete ? null : reviews.endCursor,
    timelineBefore: timeline.complete ? null : timeline.startCursor,
  };
}
