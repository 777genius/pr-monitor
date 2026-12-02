import {
  createGitHubReader,
  type GitHubGraphQLRequest,
  type GitHubReaderOptions,
} from "../../../src/index.js";
import { createReader, now, ok, pr, repository, targetRepo, windowStart } from "./board-fixture.js";
import { fixture, pull } from "./fixture.js";

export const mergeA = "c".repeat(40);
export const mergeB = "d".repeat(40);
export const replacement = "e".repeat(40);
export const oldId = 46_000_000_040;
export const newId = oldId + 1;
const rows = [
  { ...pr("PR_7", 7, "MERGED", "2026-11-30T10:00:00.000Z"), mergeCommit: { oid: mergeA } },
  { ...pr("PR_8", 8, "MERGED", "2026-11-30T10:10:00.000Z"), mergeCommit: { oid: mergeB } },
];

function rawRun(id: number, sha: string, cancelled: boolean) {
  return {
    id,
    node_id: `WFR_${id}`,
    workflow_id: 20,
    name: "Release",
    head_sha: sha,
    repository: targetRepo,
    head_repository: targetRepo,
    head_branch: "main",
    event: "push",
    run_attempt: 1,
    status: "completed",
    conclusion: cancelled ? "cancelled" : "success",
    created_at: cancelled ? "2026-11-30T10:01:00.000Z" : "2026-11-30T10:11:00.000Z",
    run_started_at: cancelled ? "2026-11-30T10:02:00.000Z" : "2026-11-30T10:12:00.000Z",
    updated_at: now,
  };
}

function rawJobs(run: ReturnType<typeof rawRun>) {
  const cancelled = run.conclusion === "cancelled";
  return ["Build", ...(cancelled ? [] : ["Deploy service"])].map((name, index) => ({
    id: run.id * 2 + index,
    node_id: `CR_${run.id}_${index}`,
    run_id: run.id,
    run_attempt: 1,
    head_sha: run.head_sha,
    name,
    status: "completed",
    conclusion: cancelled ? "cancelled" : "success",
    created_at: run.created_at,
    started_at: cancelled
      ? "2026-11-30T10:02:00.000Z"
      : index === 0
        ? "2026-11-30T10:12:00.000Z"
        : "2026-11-30T10:13:00.000Z",
    completed_at: cancelled
      ? "2026-11-30T10:05:00.000Z"
      : index === 0
        ? "2026-11-30T10:13:00.000Z"
        : "2026-11-30T10:14:00.000Z",
    html_url: `https://github.com/example/project/actions/runs/${run.id}/job/${run.id * 2 + index}`,
  }));
}

function node(run: ReturnType<typeof rawRun>) {
  return {
    id: run.node_id,
    url: `https://github.com/example/project/actions/runs/${run.id}`,
    runAttempt: 1,
    event: run.event,
    createdAt: run.created_at,
    workflow: { databaseId: run.workflow_id },
    checkSuite: {
      status: run.status.toUpperCase(),
      conclusion: run.conclusion.toUpperCase(),
      repository: {
        id: targetRepo.node_id,
        nameWithOwner: "example/project",
        defaultBranchRef: { name: "main" },
      },
      branch: { name: "main" },
      commit: {
        oid: run.head_sha,
        repository: { id: targetRepo.node_id },
        history: {
          nodes: (run.id === oldId ? [mergeA] : [replacement, mergeB, mergeA]).map((oid) => ({
            oid,
            repository: { id: targetRepo.node_id },
          })),
          pageInfo: { hasNextPage: true },
        },
      },
      checkRuns: {
        nodes: rawJobs(run).map((job) => ({
          id: job.node_id,
          name: job.name,
          startedAt: job.started_at,
          completedAt: job.completed_at,
          status: job.status.toUpperCase(),
          conclusion: job.conclusion.toUpperCase(),
          repository: { id: targetRepo.node_id },
          deployment:
            job.name === "Deploy service"
              ? {
                  id: `DEP_${job.id}`,
                  commitOid: run.head_sha,
                  environment: "production",
                  repository: { id: targetRepo.node_id },
                  latestStatus: { state: "SUCCESS", createdAt: "2026-11-30T10:15:00.000Z" },
                }
              : null,
        })),
        pageInfo: { hasNextPage: false },
      },
    },
  };
}

export type ShippingProofNode = ReturnType<typeof node>;
export type ShippingRawJob = ReturnType<typeof rawJobs>[number];

export function shippingFixture(
  options: {
    readonly proof?: (value: ShippingProofNode) => unknown;
    readonly job?: (value: ShippingRawJob) => unknown;
    readonly graphError?: boolean;
    readonly status?: number;
    readonly maximum?: number;
    readonly observedAt?: string;
  } = {},
) {
  const runs = [rawRun(oldId, mergeA, true), rawRun(newId, replacement, false)];
  const inventory = createReader({ closed: rows });
  const graphs: GitHubGraphQLRequest[] = [];
  const graphql = async (request: GitHubGraphQLRequest) => {
    graphs.push(request);
    if (request.operation !== "repository-board-shipping") {
      return inventory.graphql(request);
    }
    if (options.status !== undefined) {
      return { status: options.status, headers: {}, body: null };
    }
    return ok({
      ...(options.graphError === true
        ? { errors: [{ type: "FORBIDDEN", path: ["nodes", 0, "checkSuite"] }] }
        : {}),
      data: {
        nodes: (request.variables.ids as string[]).map((id) => {
          const run = runs.find((item) => item.node_id === id)!;
          const value = node(run);
          return options.proof ? options.proof(value) : value;
        }),
      },
    });
  };
  const api = fixture((request) => {
    const url = new URL(request.path, "https://api.github.com");
    if (url.pathname.endsWith("/actions/runs")) {
      const sha = url.searchParams.get("head_sha");
      const items = sha === null ? runs : runs.filter((item) => item.head_sha === sha);
      return ok({ workflow_runs: items, total_count: items.length });
    }
    if (url.pathname.endsWith("/jobs")) {
      const id = Number(/\/runs\/(\d+)/.exec(url.pathname)?.[1]);
      const jobs = rawJobs(runs.find((item) => item.id === id)!);
      return ok({ jobs: options.job ? jobs.map(options.job) : jobs, total_count: jobs.length });
    }
    if (url.pathname.endsWith("/deployments")) {
      return ok([]);
    }
    const number = Number(url.pathname.split("/").at(-1));
    const row = rows.find((item) => item.number === number);
    if (row) {
      return ok({
        ...pull,
        number,
        state: "closed",
        merged_at: row.mergedAt,
        merge_commit_sha: row.mergeCommit.oid,
        base: { ...pull.base, repo: { ...pull.base.repo, node_id: targetRepo.node_id } },
      });
    }
    return;
  });
  const configuration: GitHubReaderOptions = {
    transport: api.transport,
    graphql,
    now: () => options.observedAt ?? now,
    observeDeployments: true,
    expectedRepositoryId: targetRepo.node_id,
    ...(options.maximum !== undefined ? { maxBoardGraphQLCalls: options.maximum } : {}),
  };
  const reader = createGitHubReader(configuration);
  return {
    rest: api.calls,
    graphs,
    read: () => reader.repositoryBoard!({ repository, windowStart, includeDeployments: true }),
  };
}
