import assert from "node:assert/strict";
import { test } from "node:test";
import { createRepositoryBoardReader, type GitHubGraphQLRequest, type GitHubResponse } from "../../../src/index.js";

const repository = { provider: "github" as const, owner: "example", repo: "project" };
const windowStart = "2026-11-29T00:00:00.000Z";
const now = "2026-11-30T12:00:00.000Z";

function pr(id: string, number: number, state: "OPEN" | "CLOSED" | "MERGED", updatedAt: string) {
  return {
    id,
    number,
    title: `PR ${number}`,
    url: `https://github.com/example/project/pull/${number}`,
    state,
    isDraft: false,
    createdAt: "2026-11-20T00:00:00Z",
    updatedAt,
    closedAt: state === "OPEN" ? null : updatedAt,
    mergedAt: state === "MERGED" ? updatedAt : null,
    headRefName: "feature",
    baseRefName: "main",
    headRefOid: "a".repeat(40),
    baseRefOid: "b".repeat(40),
    headRepository: { id: "head-repo-1", nameWithOwner: "contributor/project" },
    author: { login: "contributor" },
    additions: 12,
    deletions: 3,
    changedFiles: 2,
    mergeCommit: state === "MERGED" ? { oid: "c".repeat(40) } : null,
    mergeable: "MERGEABLE",
    mergeStateStatus: "CLEAN",
  };
}

function ok(body: unknown): GitHubResponse {
  return { status: 200, headers: {}, body };
}

function details(id: string, threadPageHasNext = false): unknown {
  return {
    id,
    mergeQueueEntry: { id: "queue-1", position: 2, state: "QUEUED", estimatedTimeToMerge: 240 },
    reviewThreads: {
      totalCount: threadPageHasNext ? 101 : 1,
      pageInfo: { hasNextPage: threadPageHasNext },
      nodes: [{
        id: "thread-1",
        isResolved: false,
        isOutdated: false,
        path: "src/example.ts",
        line: 42,
        comments: {
          pageInfo: { hasNextPage: false },
          nodes: [{
            id: "comment-1",
            author: { login: "reviewer" },
            body: "Please handle this edge case.",
            createdAt: "2026-11-30T10:00:00Z",
            url: "https://github.com/example/project/pull/7#discussion_r1",
          }],
        },
      }],
    },
    timelineItems: {
      pageInfo: { hasPreviousPage: false },
      nodes: [{
        __typename: "AddedToMergeQueueEvent",
        id: "event-1",
        createdAt: "2026-11-30T09:00:00Z",
        actor: { login: "maintainer" },
      }],
    },
  };
}

function createReader(options: {
  readonly open?: ReturnType<typeof pr>[];
  readonly closed?: ReturnType<typeof pr>[];
  readonly threadPageHasNext?: boolean;
} = {}) {
  const calls: GitHubGraphQLRequest[] = [];
  const graphql = async (request: GitHubGraphQLRequest) => {
    calls.push(request);
    if (request.operation === "repository-board-inventory") {
      const states = request.variables.states as string[];
      const items = states.includes("OPEN") ? (options.open ?? []) : (options.closed ?? []);
      return ok({
        data: {
          repository: {
            id: "repository-node-1",
            defaultBranchRef: { name: "main" },
            pullRequests: {
              nodes: items,
              pageInfo: { hasNextPage: false, endCursor: null },
            },
          },
        },
      });
    }
    const ids = request.variables.ids as string[];
    return ok({ data: { nodes: ids.map((id) => details(id, options.threadPageHasNext)) } });
  };
  const reader = createRepositoryBoardReader({
    transport: async () => ok({}),
    graphql,
    now: () => now,
  });
  return { reader, calls };
}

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
  if (!result.ok) return;
  assert.deepEqual(result.value.pullRequests.map((item) => item.number), [2, 1]);
  assert.equal(result.value.defaultBranch, "main");
  assert.equal(result.value.repositoryId, "repository-node-1");
  assert.equal(result.value.pullRequests[0]?.headRepositoryId, "head-repo-1");
  assert.equal(result.value.pullRequests[0]?.queue?.position, 2);
  assert.equal(result.value.pullRequests[0]?.queue?.estimatedTimeToMerge, 240);
  assert.equal(result.value.pullRequests[0]?.reviewThreads[0]?.comments[0]?.author, "reviewer");
  assert.equal(result.value.pullRequests[0]?.timeline[0]?.kind, "enqueued");
  assert.equal(result.value.coverage.openPullRequests, "complete");
  assert.equal(result.value.coverage.historyPullRequests, "complete");
  assert.equal(result.value.coverage.reviewThreads, "complete");
  assert.equal(calls.filter((call) => call.operation === "repository-board-inventory").length, 2);
});

await test("review thread truncation is partial and never reported as zero threads", async () => {
  const { reader } = createReader({
    open: [pr("open-1", 7, "OPEN", "2026-11-30T08:00:00Z")],
    threadPageHasNext: true,
  });
  const result = await reader.read({ repository, windowStart });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const item = result.value.pullRequests[0]!;
  assert.equal(item.reviewThreadCount, 101);
  assert.equal(item.reviewThreads.length, 1);
  assert.equal(item.reviewThreadsComplete, false);
  assert.equal(result.value.coverage.reviewThreads, "partial");
});

await test("repository board explicitly reports missing GraphQL capability", async () => {
  const reader = createRepositoryBoardReader({ transport: async () => ok({}), now: () => now });
  const result = await reader.read({ repository, windowStart });
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error.message, /repository-level GitHub reads are unavailable/i);
});


await test("review threads and timeline events continue through their GraphQL cursors", async () => {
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
      return ok({ data: { nodes: [{
        id: "open-paged",
        mergeQueueEntry: null,
        reviewThreads: {
          totalCount: 2,
          pageInfo: { hasNextPage: true, endCursor: "review-cursor-1" },
          nodes: [{
            id: "thread-1", isResolved: false, isOutdated: false, path: "src/a.ts", line: 1,
            comments: { pageInfo: { hasNextPage: false }, nodes: [] },
          }],
        },
        timelineItems: {
          pageInfo: { hasPreviousPage: true, startCursor: "timeline-cursor-1" },
          nodes: [{
            __typename: "AddedToMergeQueueEvent", id: "event-1",
            createdAt: "2026-11-30T08:00:00Z", actor: { login: "maintainer" },
          }],
        },
      }] } });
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
            nodes: [{
              id: "thread-2", isResolved: false, isOutdated: false, path: "src/b.ts", line: 2,
              comments: { pageInfo: { hasNextPage: false }, nodes: [] },
            }],
          },
          timelineItems: {
            pageInfo: { hasPreviousPage: false, startCursor: "timeline-cursor-2" },
            nodes: [{
              __typename: "RemovedFromMergeQueueEvent", id: "event-2",
              createdAt: "2026-11-30T08:01:00Z", actor: { login: "maintainer" }, reason: "TEST",
            }],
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
  if (!result.ok) return;
  const item = result.value.pullRequests[0]!;
  assert.equal(item.reviewThreadCount, 2);
  assert.equal(item.reviewThreads.length, 2);
  assert.equal(item.reviewThreadsComplete, true);
  assert.equal(item.timeline.length, 2);
  assert.equal(item.timelineComplete, true);
  assert.equal(result.value.coverage.reviewThreads, "complete");
  assert.equal(result.value.coverage.timeline, "complete");
  assert.equal(calls.some((call) => call.operation === "repository-board-continuation"), true);
});
