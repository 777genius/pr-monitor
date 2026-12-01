import { createGitHubReader, type GitHubResponse } from "../../../src/index.js";
import { fixture, pull } from "./fixture.js";
import { boardRun, createReader, details, now, ok, pr, targetRepo } from "./board-fixture.js";

export function queueEntry(head = "c".repeat(40)) {
  return {
    id: `entry-${head}`,
    position: 2,
    state: "UNMERGEABLE",
    estimatedTimeToMerge: 240,
    enqueuedAt: "2026-11-30T09:59:00Z",
    headCommit: { oid: head, repository: { id: targetRepo.node_id } },
  };
}

function queueRun(head: string) {
  return {
    ...boardRun,
    id: 90,
    head_sha: head,
    run_attempt: 1,
    event: "merge_group",
    head_repository: targetRepo,
    pull_requests: [],
    status: "completed",
    conclusion: "failure",
    created_at: "2026-11-30T10:00:00Z",
    run_started_at: "2026-11-30T10:01:00Z",
    updated_at: "2026-11-30T10:05:00Z",
  };
}

function queueJobs() {
  return ok({
    total_count: 1,
    jobs: [
      {
        id: 901,
        name: "Merge group",
        status: "completed",
        conclusion: "failure",
        created_at: "2026-11-30T10:01:00Z",
        started_at: "2026-11-30T10:01:00Z",
        completed_at: "2026-11-30T10:05:00Z",
        html_url: null,
      },
    ],
  });
}

export function queueScenario(maxBoardGraphQLCalls?: number) {
  const state = {
    queue: queueEntry() as ReturnType<typeof queueEntry> | null,
    jobsRead: false,
    afterJobs: undefined as (() => void) | undefined,
    proofResponse: undefined as GitHubResponse | undefined,
  };
  const events: string[] = [];
  const inventory = createReader({ open: [pr("open-3", 3, "OPEN", now)] });
  const graphql: typeof inventory.graphql = async (request) => {
    events.push(`graphql:${request.operation}`);
    if (request.operation !== "repository-board-details") {
      return inventory.graphql(request);
    }
    if (state.jobsRead && state.proofResponse) {
      return state.proofResponse;
    }
    return ok({
      data: {
        nodes: (request.variables.ids as string[]).map((id) => ({
          ...(details(id) as Record<string, unknown>),
          mergeQueueEntry: state.queue,
        })),
      },
    });
  };
  const api = fixture((request) => {
    const url = new URL(request.path, "https://api.github.com");
    events.push(`rest:${url.pathname}`);
    if (url.pathname.endsWith("/actions/runs")) {
      const head = url.searchParams.get("head_sha");
      const runs = head === state.queue?.headCommit.oid ? [queueRun(head)] : [];
      return ok({ total_count: runs.length, workflow_runs: runs });
    }
    if (url.pathname.endsWith("/jobs")) {
      state.jobsRead = true;
      state.afterJobs?.();
      return queueJobs();
    }
    if (url.pathname.endsWith("/check-runs")) {
      return ok({ total_count: 0, check_runs: [] });
    }
    if (url.pathname.endsWith("/pulls/3")) {
      return ok(pull);
    }
    return;
  });
  const reader = createGitHubReader({
    transport: api.transport,
    graphql,
    now: () => now,
    ...(maxBoardGraphQLCalls === undefined ? {} : { maxBoardGraphQLCalls }),
  });
  return { state, events, api, reader };
}
