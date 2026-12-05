import type {
  RepositoryBoardPullRequest,
  RepositoryBoardSnapshot,
  WorkflowRun,
} from "../../../src/index.js";

export function sessionActivity(item: RepositoryBoardPullRequest, worktreeId: string) {
  return {
    id: "session-one",
    worktreeId: worktreeId,
    tool: "claude-code" as const,
    title: "Implement the board",
    folder: "src/features",
    branch: item.headBranch,
    state: "unknown" as const,
    model: "claude-sonnet",
    start: "2026-11-30T10:00:00Z",
    end: "2026-11-30T10:05:00Z",
    activity: [["2026-11-30T10:00:00Z", "2026-11-30T10:05:00Z"]] as const,
    branchActivity: {
      [item.headBranch]: [["2026-11-30T10:00:00Z", "2026-11-30T10:05:00Z"]] as const,
    },
    lastWords: {
      role: "agent" as const,
      text: "Implemented the board.",
      at: "2026-11-30T10:05:00Z",
    },
    recent: [
      { role: "user" as const, text: "Implement the board", at: "2026-11-30T10:00:00Z" },
      { role: "agent" as const, text: "Implemented the board.", at: "2026-11-30T10:05:00Z" },
    ],
    activityState: null,
    costUsd: 0.12,
    tokens: 12_345,
    contextPct: 42,
    events: [
      {
        kind: "commit" as const,
        branch: item.headBranch,
        at: "2026-11-30T10:01:00Z",
        label: "git commit",
        ok: true,
        durationMs: 2_000,
      },
      {
        kind: "push" as const,
        branch: item.headBranch,
        at: "2026-11-30T10:02:00Z",
        label: "git push",
        ok: false,
        durationMs: 3_000,
      },
      {
        kind: "gate" as const,
        branch: item.headBranch,
        at: "2026-11-30T10:03:00Z",
        label: "tests",
        ok: true,
        durationMs: 4_000,
      },
    ],
    observedAt: generatedAt,
  };
}

export const repository = { provider: "github" as const, owner: "example", repo: "project" };

export const generatedAt = "2026-11-30T12:00:00.000Z";

export function pr(
  overrides: Partial<RepositoryBoardPullRequest> = {},
): RepositoryBoardPullRequest {
  return {
    repository,
    number: 7,
    nodeId: "PR_node_7",
    title: "Improve project workflow",
    url: "https://github.com/example/project/pull/7",
    author: "contributor",
    headSha: "a".repeat(40),
    headBranch: "feature",
    headRepositoryId: "head-repo",
    headRepositoryFullName: "contributor/project",
    baseBranch: "main",
    baseSha: "b".repeat(40),
    state: "open",
    draft: false,
    createdAt: "2026-11-29T10:00:00.000Z",
    updatedAt: generatedAt,
    closedAt: null,
    mergedAt: null,
    mergeCommitSha: null,
    additions: 5,
    deletions: 2,
    changedFiles: 1,
    mergeable: true,
    mergeState: "CLEAN",
    queue: null,
    reviewThreads: [],
    reviewThreadCount: 0,
    reviewThreadsComplete: true,
    timeline: [],
    timelineComplete: true,
    ...overrides,
  };
}

export function board(
  prs: RepositoryBoardPullRequest[],
  overrides: Partial<RepositoryBoardSnapshot> = {},
): RepositoryBoardSnapshot {
  return {
    repository,
    repositoryId: "repo-node",
    defaultBranch: "main",
    windowStart: "2026-11-29T06:00:00.000Z",
    generatedAt,
    pullRequests: prs,
    coverage: {
      openPullRequests: "complete",
      historyPullRequests: "complete",
      metadata: "complete",
      reviewThreads: "complete",
      timeline: "complete",
    },
    issues: [],
    ...overrides,
  };
}

export const workflowRun = (overrides: Partial<WorkflowRun> = {}): WorkflowRun => ({
  id: 100,
  workflowId: 1,
  name: "Tests",
  headSha: "a".repeat(40),
  attempt: 1,
  status: "completed",
  conclusion: "failure",
  createdAt: "2026-11-30T09:00:00Z",
  startedAt: "2026-11-30T09:01:00Z",
  updatedAt: "2026-11-30T11:59:00Z",
  url: "https://github.com/example/project/actions/runs/100/attempts/1",
  jobsCoverage: "complete",
  jobs: [
    {
      id: 1,
      name: "Tests",
      status: "completed",
      conclusion: "failure",
      createdAt: null,
      startedAt: "2026-11-30T09:02:00Z",
      completedAt: "2026-11-30T09:04:00Z",
      url: null,
    },
  ],
  ...overrides,
});
