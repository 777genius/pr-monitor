import {
  createGitHubReader,
  type GitHubGraphQLRequest,
  type GitHubReaderOptions,
  type GitHubResponse,
} from "../../../src/index.js";
import { fixture } from "./fixture.js";
import {
  boardRun,
  createReader,
  now,
  ok,
  pr,
  relation,
  repository,
  windowStart,
} from "./board-fixture.js";

export const workflowPath = ".github/workflows/ci.yml";
export const workflowSource =
  "jobs:\n  build: {name: Build}\n  tests: {name: Tests, needs: build}\n";
export const definitionBlob = "b".repeat(40);
export const workflowRevision = (id: number): string => id.toString(16).padStart(40, "0");

export function rawRun(id: number, start: string, running: boolean) {
  return {
    ...boardRun,
    id,
    node_id: `WFR_${id}`,
    path: workflowPath,
    event: "pull_request",
    run_attempt: 1,
    status: running ? "in_progress" : "completed",
    conclusion: running ? null : "success",
    created_at: start,
    run_started_at: start,
    updated_at: start,
    pull_requests: [relation(3)],
  };
}
export type RawRun = ReturnType<typeof rawRun>;

export function workflowFileNode(run: RawRun) {
  return {
    id: run.node_id,
    url: `https://github.com/example/project/actions/runs/${run.id}`,
    runAttempt: run.run_attempt,
    event: run.event,
    createdAt: run.created_at,
    workflow: { databaseId: run.workflow_id },
    checkSuite: {
      commit: { oid: run.head_sha },
      repository: { id: run.repository.node_id, nameWithOwner: "example/project" },
    },
    file: {
      path: workflowPath,
      repositoryName: "example/project",
      repositoryFileUrl: `https://github.com/example/project/blob/${workflowRevision(run.id)}/${workflowPath}`,
      viewerCanReadRepository: true,
      run: {
        id: run.node_id,
        url: `https://github.com/example/project/actions/runs/${run.id}`,
        runAttempt: run.run_attempt,
      },
    },
  };
}
export type WorkflowFileNode = ReturnType<typeof workflowFileNode>;

function jobs(run: RawRun) {
  const start = Date.parse(run.run_started_at);
  const time = (seconds: number) => new Date(start + seconds * 1000).toISOString();
  const running = run.status === "in_progress";
  return [
    {
      id: run.id * 10,
      name: "Build",
      status: "completed",
      conclusion: "success",
      created_at: time(0),
      started_at: time(0),
      completed_at: time(60),
    },
    {
      id: run.id * 10 + 1,
      name: "Tests",
      status: running ? "in_progress" : "completed",
      conclusion: running ? null : "success",
      created_at: time(0),
      started_at: time(60),
      completed_at: running ? null : time(600),
    },
  ];
}

export function workflowFileReader(
  options: {
    currentId?: number;
    history?: boolean;
    changeNode?: (node: WorkflowFileNode) => unknown;
    proofResponse?: GitHubResponse;
    limits?: Pick<GitHubReaderOptions, "maxBoardGraphQLCalls">;
  } = {},
) {
  const current = rawRun(options.currentId ?? 40, "2026-11-30T11:58:00Z", true);
  const historical =
    options.history === true
      ? [rawRun(50, "2026-11-30T09:00:00Z", false), rawRun(51, "2026-11-30T10:00:00Z", false)]
      : [];
  const runs = [current, ...historical];
  const base = createReader({ open: [pr("open-3", 3, "OPEN", now)] });
  const graphCalls: GitHubGraphQLRequest[] = [];
  const graphql = async (request: GitHubGraphQLRequest) => {
    graphCalls.push(request);
    if (request.operation === "repository-board-details") {
      const ids = request.variables.ids as string[];
      return ok({
        data: {
          nodes: ids.map((id) => ({
            id,
            mergeQueueEntry: null,
            reviewThreads: {
              totalCount: 0,
              pageInfo: { hasNextPage: false },
              nodes: [],
            },
            timelineItems: { pageInfo: { hasPreviousPage: false }, nodes: [] },
          })),
        },
      });
    }
    if (request.operation !== "repository-board-workflow-files") {
      return base.graphql(request);
    }
    if (options.proofResponse) {
      return options.proofResponse;
    }
    const ids = request.variables.ids as string[];
    return ok({
      data: {
        nodes: ids.map((id) => {
          const run = runs.find((candidate) => candidate.node_id === id);
          if (!run) {
            throw new Error("Unexpected workflow node request.");
          }
          const node = workflowFileNode(run);
          return options.changeNode ? options.changeNode(node) : node;
        }),
      },
    });
  };
  const api = fixture((request) => {
    const url = new URL(request.path, "https://api.github.com");
    if (url.pathname.endsWith("/actions/runs")) {
      const selected = url.searchParams.has("status") ? historical : [current];
      return ok({ total_count: selected.length, workflow_runs: selected });
    }
    if (url.pathname.includes("/contents/")) {
      if (!runs.some((run) => url.searchParams.get("ref") === workflowRevision(run.id))) {
        throw new Error("Workflow source was not pinned to the executed revision.");
      }
      return ok({
        type: "file",
        path: workflowPath,
        encoding: "base64",
        content: btoa(workflowSource),
        size: workflowSource.length,
        sha: definitionBlob,
      });
    }
    const id = Number(/\/actions\/runs\/(\d+)/.exec(url.pathname)?.[1]);
    const run = runs.find((candidate) => candidate.id === id);
    if (run && url.pathname.endsWith("/attempts/1")) {
      return ok(run);
    }
    if (run && url.pathname.endsWith("/jobs")) {
      return ok({ total_count: 2, jobs: jobs(run) });
    }
    return;
  });
  const reader = createGitHubReader({
    transport: api.transport,
    graphql,
    now: () => now,
    ...options.limits,
  });
  const read = () =>
    reader.repositoryBoard!({
      repository,
      windowStart,
      ...(options.history === true ? { stageHistory: {} } : {}),
    });
  return { read, calls: api.calls, graphCalls, current };
}
