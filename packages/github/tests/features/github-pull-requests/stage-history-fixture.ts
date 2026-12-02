import {
  createGitHubReader,
  isGitHubReadPath,
  type GitHubRequest,
  type GitHubResponse,
  type GitHubReaderOptions,
} from "../../../src/index.js";
import {
  createReader,
  boardRun,
  targetRepo,
  repository,
  windowStart,
  now,
  ok,
} from "./board-fixture.js";

export function historyRun(id: number, changes: Record<string, unknown> = {}) {
  return {
    ...boardRun,
    id,
    run_attempt: 1,
    event: "pull_request",
    head_repository: targetRepo,
    created_at: "2026-11-29T08:00:00Z",
    run_started_at: "2026-11-29T08:01:00Z",
    updated_at: "2026-11-29T08:12:00Z",
    ...changes,
  };
}

export function historyReader(
  runs: ReturnType<typeof historyRun>[],
  override?: (request: GitHubRequest) => GitHubResponse | undefined,
  options: Partial<GitHubReaderOptions> = {},
) {
  const calls: GitHubRequest[] = [];
  const clock = { now };
  const makeReader = () =>
    createGitHubReader({
      graphql: createReader().graphql,
      now: () => clock.now,
      transport: async (request) => {
        assertPath(request.path);
        calls.push(request);
        const supplied = override?.(request);
        if (supplied) {
          return supplied;
        }
        const path = new URL(request.path, "https://api.github.com").pathname;
        if (path.endsWith("/actions/runs")) {
          return ok({ total_count: runs.length, workflow_runs: runs });
        }
        const id = Number(/\/actions\/runs\/(\d+)/.exec(path)?.[1]);
        const run = runs.find((candidate) => candidate.id === id);
        if (!run) {
          throw new Error("Unexpected history fixture request.");
        }
        if (path.endsWith("/attempts/1")) {
          return ok(run);
        }
        if (path.endsWith("/jobs")) {
          return ok({
            total_count: 1,
            jobs: [
              {
                id: id * 10,
                name: "Tests",
                status: "completed",
                conclusion: "success",
                created_at: run.run_started_at,
                started_at: run.run_started_at,
                completed_at: "2026-11-29T08:11:00Z",
              },
            ],
          });
        }
        throw new Error("Unexpected history fixture request.");
      },
      ...options,
    });
  let reader = makeReader();
  const read = (
    stageHistory: NonNullable<
      Parameters<NonNullable<typeof reader.repositoryBoard>>[0]["stageHistory"]
    > = {},
  ) => reader.repositoryBoard!({ repository, windowStart, stageHistory });
  return {
    read,
    calls,
    clock,
    restart() {
      reader = makeReader();
    },
  };
}

function assertPath(path: string): void {
  if (!isGitHubReadPath(path)) {
    throw new Error("History fixture rejected an unapproved source request.");
  }
}
