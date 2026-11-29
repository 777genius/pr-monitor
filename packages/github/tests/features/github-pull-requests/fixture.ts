import type { GitHubRequest, GitHubResponse, GitHubTransport } from "../../../src/index.js";
import { isGitHubReadPath } from "../../../src/index.js";

export const head = "a".repeat(40);
export const repository = { provider: "github", owner: "example", repo: "project" } as const;
export const now = "2026-11-28T12:10:00Z";
export const pull = {
  number: 3,
  title: "Add safe monitoring",
  state: "open",
  draft: false,
  merged_at: null,
  user: { login: "contributor" },
  head: { sha: head, ref: "feature" },
  base: { ref: "main", repo: { name: "project", owner: { login: "example" } } },
  created_at: "2026-11-28T12:00:00Z",
  updated_at: "2026-11-28T12:05:00Z",
  mergeable: true,
  mergeable_state: "clean",
};
export const check = {
  id: 4,
  name: "CI",
  head_sha: head,
  status: "completed",
  conclusion: "success",
  app: { id: 9 },
  started_at: "2026-11-28T12:02:00Z",
  completed_at: "2026-11-28T12:05:00Z",
  html_url: "https://github.com/example/project/runs/4",
};
export const run = {
  id: 40,
  workflow_id: 8,
  name: "Build",
  head_sha: head,
  run_attempt: 2,
  status: "completed",
  conclusion: "success",
  created_at: "2026-11-28T12:00:00Z",
  run_started_at: "2026-11-28T12:03:00Z",
  updated_at: "2026-11-28T12:05:00Z",
};

export type Override = (
  request: GitHubRequest,
  calls: readonly GitHubRequest[],
) => GitHubResponse | undefined;

export function fixture(override?: Override): {
  readonly transport: GitHubTransport;
  readonly calls: GitHubRequest[];
} {
  const calls: GitHubRequest[] = [];
  const transport: GitHubTransport = async (request) => {
    if (!isGitHubReadPath(request.path)) {
      throw new Error(`Unexpected API path ${request.path}`);
    }
    calls.push(request);
    const supplied = override?.(request, calls);
    if (supplied) {
      return supplied;
    }
    const url = new URL(request.path, "https://api.github.com");
    const path = url.pathname;
    let body: unknown;
    if (path.endsWith("/pulls")) {
      body = [pull];
    } else if (path.endsWith("/pulls/3")) {
      body = pull;
    } else if (path.endsWith("/check-runs")) {
      body = { total_count: 1, check_runs: [check] };
    } else if (path.endsWith("/statuses")) {
      body = [];
    } else if (path.endsWith("/reviews")) {
      body = [
        {
          id: 5,
          user: { login: "reviewer" },
          state: "APPROVED",
          commit_id: "b".repeat(40),
          submitted_at: "2026-11-28T12:04:00Z",
          html_url: "https://github.com/example/project/pull/3#review-5",
        },
      ];
    } else if (path.endsWith("/actions/runs")) {
      body = { total_count: 1, workflow_runs: [run] };
    } else if (path.endsWith("/attempts/1")) {
      body = {
        ...run,
        run_attempt: 1,
        conclusion: "failure",
        run_started_at: "2026-11-28T12:01:00Z",
      };
    } else if (path.endsWith("/jobs")) {
      const attempt = path.includes("/attempts/1/") ? 1 : 2;
      body = {
        total_count: 1,
        jobs: [
          {
            id: 200 + attempt,
            name: "test (linux, node24)",
            status: "completed",
            conclusion: attempt === 1 ? "failure" : "success",
            created_at: "2026-11-28T12:03:00Z",
            started_at: "2026-11-28T12:03:20Z",
            completed_at: "2026-11-28T12:05:00Z",
            html_url: `https://github.com/example/project/actions/runs/40/job/${200 + attempt}`,
          },
        ],
      };
    } else {
      throw new Error("Unexpected fixture request.");
    }
    return { status: 200, headers: {}, body };
  };
  return { transport, calls };
}
