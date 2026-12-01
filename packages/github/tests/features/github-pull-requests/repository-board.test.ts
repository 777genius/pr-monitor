import assert from "node:assert/strict";
import { test } from "node:test";
import { createGitHubReader, createRepositoryBoardReader, type GitHubGraphQLRequest, type GitHubResponse } from "../../../src/index.js";
import { fixture, pull, run } from "./fixture.js";

const repository = { provider: "github" as const, owner: "example", repo: "project" };
const windowStart = "2026-11-29T00:00:00.000Z";
const now = "2026-11-30T12:00:00.000Z";
const targetRepo = { id: 1, node_id: "repository-node-1" };
const headRepo = { id: 2, node_id: "head-repo-1" };
const boardRun = { ...run, repository: targetRepo, head_repository: headRepo, head_branch: "feature" };
const relation = (number: number) => ({ number, head: { sha: run.head_sha, repo: { id: headRepo.id } }, base: { repo: { id: targetRepo.id } } });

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

function details(id: string, threadPageHasNext = false, commentPageHasNext = false): unknown {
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
          pageInfo: { hasNextPage: commentPageHasNext },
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
  readonly commentPageHasNext?: boolean;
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
    return ok({ data: { nodes: ids.map((id) => details(id, options.threadPageHasNext, options.commentPageHasNext)) } });
  };
  const reader = createRepositoryBoardReader({
    transport: async () => ok({}),
    graphql,
    now: () => now,
  });
  return { reader, calls, graphql };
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
  if (!result.ok) return;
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

await test("zero-valued PR counters and an empty complete review connection are valid evidence", async () => {
  const { graphql } = createReader({ open: [
    { ...pr("zero", 3, "OPEN", now), additions: 0, deletions: 0, changedFiles: 0 },
  ] });
  const reader = createRepositoryBoardReader({
    transport: async () => ok({}),
    now: () => now,
    graphql: async (request) => request.operation === "repository-board-details"
      ? ok({ data: { nodes: [{
        id: "zero", mergeQueueEntry: null,
        reviewThreads: { totalCount: 0, pageInfo: { hasNextPage: false }, nodes: [] },
        timelineItems: { pageInfo: { hasPreviousPage: false }, nodes: [] },
      }] } })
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

await test("host reader joins inventory to exact PR-head workflow attempts through the REST transport", async () => {
  const { graphql } = createReader({ open: [pr("open-3", 3, "OPEN", now)] });
  const api = fixture((request) => {
    if (request.path.includes("/actions/runs?")) return ok({ workflow_runs: [
      { ...boardRun, event: "pull_request", pull_requests: [relation(3)] },
      { ...run, id: 41, event: "push" },
      { ...boardRun, id: 42, event: "pull_request", pull_requests: [relation(7)] },
    ] });
    return undefined;
  });
  const reader = createGitHubReader({ transport: api.transport, graphql, now: () => now });
  assert.ok(reader.repositoryBoard);
  const result = await reader.repositoryBoard({ repository, windowStart });
  assert.ok(result.ok);
  const ci = result.value.pullRequests[0]?.ci;
  assert.ok(ci);
  assert.deepEqual(ci.runs.map((item) => [item.id, item.attempt]), [[40, 1], [40, 2]]);
  assert.equal(ci.runs[1]?.jobsCoverage, "complete");
  assert.ok(api.calls.some((call) => call.path.includes("/attempts/1/jobs")));
  assert.ok(api.calls.some((call) => call.path.includes("/attempts/2/jobs")));
  assert.ok(api.calls.some((call) => call.path.endsWith("/pulls/3")));
  assert.ok(!api.calls.some((call) => /\/runs\/(41|42)\//.test(call.path)));
});

await test("a head change during CI enrichment withholds the old attempt evidence", async () => {
  const { graphql } = createReader({ open: [pr("open-3", 3, "OPEN", now)] });
  const api = fixture((request) => {
    if (request.path.includes("/actions/runs?")) return ok({ workflow_runs: [
      { ...boardRun, event: "pull_request", pull_requests: [relation(3)] },
    ] });
    if (request.path.endsWith("/pulls/3")) return ok({ ...pull, head: { ...pull.head, sha: "c".repeat(40) } });
    return undefined;
  });
  const reader = createGitHubReader({ transport: api.transport, graphql, now: () => now });
  assert.ok(reader.repositoryBoard);
  const result = await reader.repositoryBoard({ repository, windowStart });
  assert.ok(result.ok);
  assert.equal(result.value.pullRequests[0]?.ci, undefined);
  assert.ok(result.value.issues.some((issue) => issue.code === "head_changed"));
});

await test("the total GraphQL budget preserves inventory rows and reports unread details as partial", async () => {
  const { graphql, calls } = createReader({
    open: Array.from({ length: 50 }, (_, i) => pr(`open-${i + 1}`, i + 1, "OPEN", now)),
  });
  const reader = createRepositoryBoardReader({ transport: async () => ok({}), graphql, now: () => now, maxBoardGraphQLCalls: 3 });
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
    graphql: async (request) => request.operation === "repository-board-details"
      ? ok({ data: { nodes: [details("open-3")] }, errors: [{ message: "partial" }] })
      : graphql(request),
  });
  const result = await reader.read({ repository, windowStart });
  assert.ok(result.ok);
  assert.equal(result.value.pullRequests[0]?.reviewThreadsComplete, false);
  assert.equal(result.value.pullRequests[0]?.timelineComplete, false);
  assert.equal(result.value.coverage.reviewThreads, "partial");
});

await test("bounded CI refresh rotates across open PRs and never treats retained attempts as current", async () => {
  let observedAt = Date.parse(now);
  const rows = Array.from({ length: 6 }, (_, i) => ({
    ...pr(`open-${i + 1}`, i + 1, "OPEN", now),
    headRefOid: String(i + 1).repeat(40),
  }));
  const { graphql } = createReader({ open: rows });
  const api = fixture((request) => {
    const url = new URL(request.path, "https://api.github.com");
    if (url.pathname.endsWith("/actions/runs")) return ok({ workflow_runs: [] });
    const number = Number(url.pathname.split("/").at(-1));
    const row = rows.find((entry) => entry.number === number);
    if (row) return ok({ ...pull, number, head: { ...pull.head, sha: row.headRefOid } });
    return undefined;
  });
  const reader = createGitHubReader({ transport: api.transport, graphql, now: () => new Date(observedAt).toISOString() });
  assert.ok(reader.repositoryBoard);
  const first = await reader.repositoryBoard({ repository, windowStart });
  assert.ok(first.ok);
  assert.deepEqual(first.value.pullRequests.filter((item) => item.ci).map((item) => item.number), [1, 2, 3, 4]);
  observedAt += 30_000;
  const second = await reader.repositoryBoard({ repository, windowStart });
  assert.ok(second.ok);
  assert.deepEqual(second.value.pullRequests.filter((item) => item.ci && !item.ci.stale).map((item) => item.number), [1, 2, 5, 6]);
  assert.deepEqual(second.value.pullRequests.filter((item) => item.ci?.stale).map((item) => item.number), [3, 4]);
  rows[2] = { ...rows[2]!, headRefOid: "f".repeat(40) };
  observedAt += 30_000;
  const third = await reader.repositoryBoard({ repository, windowStart });
  assert.ok(third.ok);
  assert.equal(third.value.pullRequests.find((item) => item.number === 3)?.ci?.stale, undefined);
});

await test("merged inventory correlates only exact default-branch push builds", async () => {
  const merged = pr("merged-3", 3, "MERGED", "2026-11-28T11:59:00Z");
  const mergeSha = merged.mergeCommit!.oid;
  const { graphql } = createReader({ closed: [merged] });
  const api = fixture((request) => {
    if (request.path.includes("/actions/runs?")) return ok({ workflow_runs: [
      { ...boardRun, head_repository: targetRepo, head_sha: mergeSha, run_attempt: 1, event: "push", head_branch: "main" },
      { ...run, id: 41, head_sha: mergeSha, run_attempt: 1, event: "push", head_branch: "other" },
      { ...run, id: 42, head_sha: mergeSha, run_attempt: 1, event: "pull_request", head_branch: "main" },
    ] });
    if (request.path.endsWith("/pulls/3")) return ok({ ...pull, state: "closed", merged_at: merged.mergedAt, merge_commit_sha: mergeSha });
    return undefined;
  });
  const reader = createGitHubReader({ transport: api.transport, graphql, now: () => now });
  assert.ok(reader.repositoryBoard);
  const result = await reader.repositoryBoard({ repository, windowStart: "2026-11-27T00:00:00Z" });
  assert.ok(result.ok);
  assert.deepEqual(result.value.pullRequests[0]?.ci?.runs.map((item) => item.id), [40]);
  assert.ok(api.calls.some((call) => call.path.includes(`head_sha=${mergeSha}`)));
});

await test("board collects external commit status and check-run facts alongside workflow evidence", async () => {
  const { graphql } = createReader({ open: [pr("open-3", 3, "OPEN", now)] });
  const api = fixture((request) => {
    if (request.path.includes("/actions/runs?")) return ok({ workflow_runs: [] });
    if (request.path.includes("/statuses?")) return ok([{
      id: 77, context: "External CI", state: "failure", target_url: "https://github.com/example/project/pull/3",
      updated_at: now, created_at: now,
    }]);
    return undefined;
  });
  const reader = createGitHubReader({ transport: api.transport, graphql, now: () => now });
  assert.ok(reader.repositoryBoard);
  const result = await reader.repositoryBoard({ repository, windowStart });
  assert.ok(result.ok);
  assert.equal(result.value.pullRequests[0]?.ci?.checksCoverage, "complete");
  assert.ok(result.value.pullRequests[0]?.ci?.checks?.some((check) => check.name === "External CI" && check.conclusion === "failure"));
});

await test("a response with an unfulfilled total_count never proves complete workflow coverage", async () => {
  const { graphql } = createReader({ open: [pr("open-3", 3, "OPEN", now)] });
  const api = fixture((request) => request.path.includes("/actions/runs?") ? ok({ total_count: 1001, workflow_runs: [] }) : undefined);
  const reader = createGitHubReader({ transport: api.transport, graphql, now: () => now });
  assert.ok(reader.repositoryBoard);
  const result = await reader.repositoryBoard({ repository, windowStart });
  assert.ok(result.ok);
  assert.equal(result.value.pullRequests[0]?.ci?.coverage, "partial");
  assert.ok(result.value.issues.some((issue) => issue.code === "truncated"));
});

await test("board revalidates fresh provider merge state before admitting ready evidence", async () => {
  const { graphql } = createReader({ open: [pr("open-3", 3, "OPEN", now)] });
  const api = fixture((request) => {
    if (request.path.includes("/actions/runs?")) return ok({ workflow_runs: [] });
    if (request.path.endsWith("/pulls/3")) return ok({ ...pull, mergeable_state: "blocked" });
    return undefined;
  });
  const reader = createGitHubReader({ transport: api.transport, graphql, now: () => now });
  assert.ok(reader.repositoryBoard);
  const result = await reader.repositoryBoard({ repository, windowStart });
  assert.ok(result.ok);
  assert.equal(result.value.pullRequests[0]?.ci?.mergeStateConfirmed, false);
});

await test("deployment reports require both host capability and explicit request; missing optional permission is isolated", async () => {
  const merged = pr("merged-3", 3, "MERGED", "2026-11-28T11:59:00Z");
  const mergeSha = merged.mergeCommit!.oid;
  const { graphql } = createReader({ closed: [merged] });
  const api = fixture((request) => {
    if (request.path.includes("/actions/runs?")) return ok({ workflow_runs: [] });
    if (request.path.endsWith("/pulls/3")) return ok({ ...pull, state: "closed", merged_at: merged.mergedAt, merge_commit_sha: mergeSha });
    if (request.path.includes("/deployments?")) return { status: 403, headers: {}, body: {} };
    return undefined;
  });
  const reader = createGitHubReader({ transport: api.transport, graphql, now: () => now, observeDeployments: true });
  assert.ok(reader.repositoryBoard);
  const request = { repository, windowStart: "2026-11-27T00:00:00Z" };
  const without = await reader.repositoryBoard(request);
  assert.ok(without.ok);
  assert.ok(!api.calls.some((call) => call.path.includes("/deployments?")));
  const withReports = await reader.repositoryBoard({ ...request, includeDeployments: true });
  assert.ok(withReports.ok);
  assert.equal(withReports.value.pullRequests[0]?.ci?.deployments?.coverage, "unavailable");
  assert.ok(withReports.value.issues.some((issue) => issue.section === "deployments" && issue.code === "source_permission_missing"));
  assert.ok(!withReports.value.issues.some((issue) => issue.code === "forbidden"));
  assert.ok(api.calls.at(-1)?.path.endsWith("/pulls/3"));
  const again = await reader.repositoryBoard(request);
  assert.ok(again.ok);
  assert.equal(again.value.pullRequests[0]?.ci?.deployments, undefined);
});

await test("workflow association rejects wrong repository and incomplete explicit PR relations", async () => {
  const { graphql } = createReader({ open: [pr("open-3", 3, "OPEN", now)] });
  const api = fixture((request) => {
    if (request.path.includes("/actions/runs?")) return ok({ workflow_runs: [
      { ...boardRun, event: "pull_request", run_attempt: 1, pull_requests: [relation(3)] },
      { ...boardRun, id: 41, run_attempt: 1, event: "pull_request", head_repository: { id: 99, node_id: "other-fork" }, pull_requests: [relation(3)] },
      { ...boardRun, id: 42, run_attempt: 1, event: "pull_request", repository: { id: 99, node_id: "other-base" }, pull_requests: [relation(3)] },
      { ...boardRun, id: 43, run_attempt: 1, event: "pull_request", pull_requests: [{ number: 3 }] },
      { ...boardRun, id: 44, run_attempt: 1, event: "pull_request", pull_requests: [relation(7)] },
    ] });
    return undefined;
  });
  const reader = createGitHubReader({ transport: api.transport, graphql, now: () => now });
  assert.ok(reader.repositoryBoard);
  const result = await reader.repositoryBoard({ repository, windowStart });
  assert.ok(result.ok);
  assert.deepEqual(result.value.pullRequests[0]?.ci?.runs.map((item) => item.id), [40]);
  assert.equal(result.value.pullRequests[0]?.ci?.coverage, "partial");
});
