import assert from "node:assert/strict";
import { test } from "node:test";
import { createRepositoryBoardReader } from "../../../src/index.js";
import type { GitHubGraphQLRequest } from "../../../src/index.js";
import { repository, windowStart, now, pr, ok, details, createReader } from "./board-fixture.js";

await test("repository board keeps every open PR and only the recent closed/merged history", async () => {
  const { reader, calls } = createReader({
    open: [pr("open-old", 1, "OPEN", "2026-10-01T00:00:00Z")],
    closed: [
      pr("closed-recent", 2, "CLOSED", "2026-11-30T08:00:00Z"),
      pr("merged-old", 3, "MERGED", "2026-11-01T08:00:00Z"),
    ],
  });
  const result = await reader.read({ repository, windowStart });
  assert.equal(result.ok, true);
  assert.deepEqual(
    result.value.pullRequests.map((item) => item.number),
    [2, 1],
  );
  assert.equal(result.value.defaultBranch, "main");
  assert.equal(result.value.repositoryId, "repository-node-1");
  assert.equal(result.value.pullRequests[0]?.headRepositoryId, "head-repo-1");
  assert.equal(result.value.pullRequests[0].queue?.position, 2);
  assert.equal(result.value.pullRequests[0].queue.estimatedTimeToMerge, 240);
  assert.equal(result.value.pullRequests[0].reviewThreads[0]?.comments[0]?.author, "reviewer");
  assert.equal(result.value.pullRequests[0].timeline[0]?.kind, "enqueued");
  assert.equal(result.value.coverage.openPullRequests, "complete");
  assert.equal(result.value.coverage.historyPullRequests, "complete");
  assert.equal(result.value.coverage.reviewThreads, "complete");
  assert.equal(calls.filter((call) => call.operation === "repository-board-inventory").length, 2);
});

await test("same-second closed inventory paginates beyond the Search 1,000-result cap", async () => {
  const closed = Array.from({ length: 1101 }, (_, index) =>
    pr(`closed-${index + 1}`, index + 1, "CLOSED", now),
  );
  const calls: GitHubGraphQLRequest[] = [];
  const graphql = async (request: GitHubGraphQLRequest) => {
    calls.push(request);
    if (request.operation === "repository-board-inventory") {
      const states = request.variables.states as string[];
      const items = states.includes("OPEN") ? [] : closed;
      const offset = request.variables.after === null ? 0 : Number(request.variables.after);
      const page = items.slice(offset, offset + 100);
      return ok({
        data: {
          repository: {
            id: "repository-node-1",
            defaultBranchRef: { name: "main" },
            pullRequests: {
              nodes: page,
              pageInfo: {
                hasNextPage: offset + page.length < items.length,
                endCursor: String(offset + page.length),
              },
            },
          },
        },
      });
    }
    if (request.operation === "repository-board-details") {
      const ids = request.variables.ids as string[];
      return ok({ data: { nodes: ids.map((id) => details(id)) } });
    }
    throw new Error("Unexpected GraphQL operation.");
  };
  const reader = createRepositoryBoardReader({
    transport: async () => ok({}),
    graphql,
    now: () => now,
  });
  const result = await reader.read({ repository, windowStart });
  assert.ok(result.ok);
  assert.equal(result.value.pullRequests.length, 1101);
  assert.equal(result.value.coverage.historyPullRequests, "complete");
  assert.equal(new Set(result.value.pullRequests.map((item) => item.nodeId)).size, 1101);
  assert.equal(
    calls.filter(
      (call) =>
        call.operation === "repository-board-inventory" &&
        (call.variables.states as string[]).includes("CLOSED"),
    ).length,
    12,
  );
  assert.ok(calls.some((call) => call.variables.after === "1000"));
  assert.equal(result.value.coverage.metadata, "partial");
});

await test("review thread truncation is partial and never reported as zero threads", async () => {
  const { reader } = createReader({
    open: [pr("open-1", 7, "OPEN", "2026-11-30T08:00:00Z")],
    threadPageHasNext: true,
  });
  const result = await reader.read({ repository, windowStart });
  assert.equal(result.ok, true);
  const item = result.value.pullRequests[0]!;
  assert.equal(item.reviewThreadCount, 101);
  assert.equal(item.reviewThreads.length, 1);
  assert.equal(item.reviewThreadsComplete, false);
  assert.equal(result.value.coverage.reviewThreads, "partial");
});

await test("truncated review comments keep the review evidence explicitly partial", async () => {
  const { reader } = createReader({
    open: [pr("open-comment-truncated", 9, "OPEN", "2026-11-30T08:00:00Z")],
    commentPageHasNext: true,
  });
  const result = await reader.read({ repository, windowStart });
  assert.ok(result.ok);
  const item = result.value.pullRequests[0]!;
  assert.equal(item.reviewThreads.length, 1);
  assert.equal(item.reviewThreads[0]?.commentsComplete, false);
  assert.equal(item.reviewThreadsComplete, false);
  assert.equal(result.value.coverage.reviewThreads, "partial");
});

await test("repository board explicitly reports missing GraphQL capability", async () => {
  const reader = createRepositoryBoardReader({ transport: async () => ok({}), now: () => now });
  const result = await reader.read({ repository, windowStart });
  assert.equal(result.ok, false);
  assert.match(result.error.message, /repository-level GitHub reads are unavailable/i);
});

async function checkReviewContinuation(truncatedThread: string | null): Promise<void> {
  const fixtureThread = (id: string, path: string, line: number) => ({
    id,
    isResolved: false,
    isOutdated: false,
    path,
    line,
    comments: { pageInfo: { hasNextPage: truncatedThread === id }, nodes: [] },
  });
  const calls: GitHubGraphQLRequest[] = [];
  const graphql = async (request: GitHubGraphQLRequest) => {
    calls.push(request);
    if (request.operation === "repository-board-inventory") {
      return ok({
        data: {
          repository: {
            id: "repository-node-1",
            defaultBranchRef: { name: "main" },
            pullRequests: {
              nodes: [pr("open-paged", 8, "OPEN", "2026-11-30T08:00:00Z")],
              pageInfo: { hasNextPage: false, endCursor: null },
            },
          },
        },
      });
    }
    if (request.operation === "repository-board-details") {
      return ok({
        data: {
          nodes: [
            {
              id: "open-paged",
              mergeQueueEntry: null,
              reviewThreads: {
                totalCount: 2,
                pageInfo: { hasNextPage: true, endCursor: "review-cursor-1" },
                nodes: [fixtureThread("thread-1", "src/a.ts", 1)],
              },
              timelineItems: {
                pageInfo: { hasPreviousPage: true, startCursor: "timeline-cursor-1" },
                nodes: [
                  {
                    __typename: "AddedToMergeQueueEvent",
                    id: "event-1",
                    createdAt: "2026-11-30T08:00:00Z",
                    actor: { login: "maintainer" },
                  },
                ],
              },
            },
          ],
        },
      });
    }
    assert.equal(request.operation, "repository-board-continuation");
    assert.equal(request.variables.reviewAfter, "review-cursor-1");
    assert.equal(request.variables.timelineBefore, "timeline-cursor-1");
    return ok({
      data: {
        node: {
          reviewThreads: {
            totalCount: 2,
            pageInfo: { hasNextPage: false, endCursor: "review-cursor-2" },
            nodes: [fixtureThread("thread-2", "src/b.ts", 2)],
          },
          timelineItems: {
            pageInfo: { hasPreviousPage: false, startCursor: "timeline-cursor-2" },
            nodes: [
              {
                __typename: "RemovedFromMergeQueueEvent",
                id: "event-2",
                createdAt: "2026-11-30T08:01:00Z",
                actor: { login: "maintainer" },
                reason: "TEST",
              },
            ],
          },
        },
      },
    });
  };
  const reader = createRepositoryBoardReader({
    transport: async () => ok({}),
    graphql,
    now: () => now,
    maxReviewPages: 3,
    maxTimelinePages: 3,
  });
  const result = await reader.read({ repository, windowStart });
  assert.equal(result.ok, true);
  const item = result.value.pullRequests[0]!;
  assert.equal(item.reviewThreadCount, 2);
  assert.equal(item.reviewThreads.length, 2);
  assert.deepEqual(
    item.reviewThreads.map((thread) => thread.commentsComplete),
    [truncatedThread !== "thread-1", truncatedThread !== "thread-2"],
  );
  assert.equal(item.reviewThreadsComplete, truncatedThread === null);
  assert.equal(item.timeline.length, 2);
  assert.equal(item.timelineComplete, true);
  assert.equal(
    result.value.coverage.reviewThreads,
    truncatedThread === null ? "complete" : "partial",
  );
  assert.equal(result.value.coverage.timeline, "complete");
  assert.equal(
    calls.filter((call) => call.operation === "repository-board-continuation").length,
    1,
  );
}

await test("review threads and timeline events continue through their GraphQL cursors", async () => {
  await checkReviewContinuation(null);
});

await test("paginated threads retain partial comment coverage without rereading the final page", async () => {
  await checkReviewContinuation("thread-1");
  await checkReviewContinuation("thread-2");
});

await test("zero-valued PR counters and an empty complete review connection are valid evidence", async () => {
  const { graphql } = createReader({
    open: [{ ...pr("zero", 3, "OPEN", now), additions: 0, deletions: 0, changedFiles: 0 }],
  });
  const reader = createRepositoryBoardReader({
    transport: async () => ok({}),
    now: () => now,
    graphql: async (request) =>
      request.operation === "repository-board-details"
        ? ok({
            data: {
              nodes: [
                {
                  id: "zero",
                  mergeQueueEntry: null,
                  reviewThreads: { totalCount: 0, pageInfo: { hasNextPage: false }, nodes: [] },
                  timelineItems: { pageInfo: { hasPreviousPage: false }, nodes: [] },
                },
              ],
            },
          })
        : graphql(request),
  });
  const result = await reader.read({ repository, windowStart });
  assert.ok(result.ok);
  const item = result.value.pullRequests[0]!;
  assert.equal(item.additions, 0);
  assert.equal(item.deletions, 0);
  assert.equal(item.changedFiles, 0);
  assert.equal(item.reviewThreadCount, 0);
  assert.equal(item.reviewThreadsComplete, true);
});

await test("the total GraphQL budget preserves inventory rows and reports unread details as partial", async () => {
  const { graphql, calls } = createReader({
    open: Array.from({ length: 50 }, (_, i) => pr(`open-${i + 1}`, i + 1, "OPEN", now)),
  });
  const reader = createRepositoryBoardReader({
    transport: async () => ok({}),
    graphql,
    now: () => now,
    maxBoardGraphQLCalls: 3,
  });
  const result = await reader.read({ repository, windowStart });
  assert.ok(result.ok);
  assert.equal(calls.length, 3);
  assert.equal(result.value.pullRequests.length, 50);
  assert.equal(result.value.coverage.openPullRequests, "complete");
  assert.equal(result.value.coverage.metadata, "partial");
  assert.equal(result.value.pullRequests.filter((item) => item.reviewThreadsComplete).length, 10);
  assert.ok(result.value.issues.some((item) => item.code === "truncated"));
});

await test("GraphQL partial errors cannot produce complete review or timeline evidence", async () => {
  const { graphql } = createReader({ open: [pr("open-3", 3, "OPEN", now)] });
  const reader = createRepositoryBoardReader({
    transport: async () => ok({}),
    now: () => now,
    graphql: async (request) =>
      request.operation === "repository-board-details"
        ? ok({ data: { nodes: [details("open-3")] }, errors: [{ message: "partial" }] })
        : graphql(request),
  });
  const result = await reader.read({ repository, windowStart });
  assert.ok(result.ok);
  assert.equal(result.value.pullRequests[0]?.reviewThreadsComplete, false);
  assert.equal(result.value.pullRequests[0].timelineComplete, false);
  assert.equal(result.value.coverage.reviewThreads, "partial");
});
