import {
  createRepositoryBoardReader,
  type GitHubGraphQLRequest,
  type GitHubResponse,
} from "../../../src/index.js";
import { run } from "./fixture.js";

export const repository = { provider: "github" as const, owner: "example", repo: "project" };

export const windowStart = "2026-11-29T00:00:00.000Z";

export const now = "2026-11-30T12:00:00.000Z";

export const targetRepo = { id: 1, node_id: "repository-node-1" };

export const headRepo = { id: 2, node_id: "head-repo-1" };

export const boardRun = {
  ...run,
  repository: targetRepo,
  head_repository: headRepo,
  head_branch: "feature",
};

export const relation = (number: number) => ({
  number,
  head: { sha: run.head_sha, repo: { id: headRepo.id } },
  base: { repo: { id: targetRepo.id } },
});

export function pr(
  id: string,
  number: number,
  state: "OPEN" | "CLOSED" | "MERGED",
  updatedAt: string,
) {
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

export function ok(body: unknown): GitHubResponse {
  return { status: 200, headers: {}, body };
}

export function details(
  id: string,
  threadPageHasNext = false,
  commentPageHasNext = false,
): unknown {
  return {
    id,
    mergeQueueEntry: { id: "queue-1", position: 2, state: "QUEUED", estimatedTimeToMerge: 240 },
    reviewThreads: {
      totalCount: threadPageHasNext ? 101 : 1,
      pageInfo: { hasNextPage: threadPageHasNext },
      nodes: [
        {
          id: "thread-1",
          isResolved: false,
          isOutdated: false,
          path: "src/example.ts",
          line: 42,
          comments: {
            pageInfo: { hasNextPage: commentPageHasNext },
            nodes: [
              {
                id: "comment-1",
                author: { login: "reviewer" },
                body: "Please handle this edge case.",
                createdAt: "2026-11-30T10:00:00Z",
                url: "https://github.com/example/project/pull/7#discussion_r1",
              },
            ],
          },
        },
      ],
    },
    timelineItems: {
      pageInfo: { hasPreviousPage: false },
      nodes: [
        {
          __typename: "AddedToMergeQueueEvent",
          id: "event-1",
          createdAt: "2026-11-30T09:00:00Z",
          actor: { login: "maintainer" },
        },
      ],
    },
  };
}

export function createReader(
  options: {
    readonly open?: ReturnType<typeof pr>[];
    readonly closed?: ReturnType<typeof pr>[];
    readonly threadPageHasNext?: boolean;
    readonly commentPageHasNext?: boolean;
  } = {},
) {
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
    return ok({
      data: {
        nodes: ids.map((id) => details(id, options.threadPageHasNext, options.commentPageHasNext)),
      },
    });
  };
  const reader = createRepositoryBoardReader({
    transport: async () => ok({}),
    graphql,
    now: () => now,
  });
  return { reader, calls, graphql };
}
