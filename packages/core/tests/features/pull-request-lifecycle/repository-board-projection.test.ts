import assert from "node:assert/strict";
import { test } from "node:test";
import { expireProductionObservation, inflightTimeSplit, agentAbsence, buildInflightRows, projectRepositoryBoardToInflight, statusMeaning, summarizeInflightRows, waitingOn } from "../../../src/index.js";
import type { RepositoryBoardPullRequest, RepositoryBoardSnapshot, WorkflowRun } from "../../../src/index.js";

const repository = { provider: "github" as const, owner: "example", repo: "project" };
const generatedAt = "2026-11-30T12:00:00.000Z";
function pr(overrides: Partial<RepositoryBoardPullRequest> = {}): RepositoryBoardPullRequest {
  return {
    repository, number: 7, nodeId: "PR_node_7", title: "Improve project workflow",
    url: "https://github.com/example/project/pull/7", author: "contributor",
    headSha: "a".repeat(40), headBranch: "feature", headRepositoryId: "head-repo",
    headRepositoryFullName: "contributor/project", baseBranch: "main", baseSha: "b".repeat(40),
    state: "open", draft: false, createdAt: "2026-11-29T10:00:00.000Z", updatedAt: generatedAt,
    closedAt: null, mergedAt: null, mergeCommitSha: null, additions: 5, deletions: 2,
    changedFiles: 1, mergeable: true, mergeState: "CLEAN", queue: null,
    reviewThreads: [], reviewThreadCount: 0, reviewThreadsComplete: true, timeline: [],
    timelineComplete: true, ...overrides,
  };
}
function board(prs: RepositoryBoardPullRequest[], overrides: Partial<RepositoryBoardSnapshot> = {}): RepositoryBoardSnapshot {
  return {
    repository, repositoryId: "repo-node", defaultBranch: "main",
    windowStart: "2026-11-29T06:00:00.000Z", generatedAt, pullRequests: prs,
    coverage: { openPullRequests: "complete", historyPullRequests: "complete", metadata: "complete", reviewThreads: "complete", timeline: "complete" },
    issues: [], ...overrides,
  };
}
await test("repository board projection does not invent CI, production, agent spans or ETAs", () => {
  const projected = projectRepositoryBoardToInflight(board([pr()]));
  assert.equal(projected.prs.length, 1);
  assert.deepEqual(projected.prs[0]?.spans, []);
  assert.equal(projected.prs[0].evidenceCoverage?.checks, "unavailable");
  assert.equal(projected.prs[0].evidenceCoverage?.production, "unavailable");
  assert.deepEqual(projected.sessions, []);
  const row = buildInflightRows(projected, Date.parse(generatedAt))[0];
  assert.equal(row?.forecast.landsAt, null);
  assert.equal(row.status.fact, "CI evidence unavailable");
});
await test("queue and unresolved review evidence survive while partial thread counts remain lower bounds", () => {
  const item = pr({
    queue: { id: "queue-7", position: 2, state: "MERGEABLE", estimatedTimeToMerge: 240 },
    reviewThreads: [{ id: "thread-1", isResolved: false, isOutdated: false, path: "src/index.ts", line: 8, comments: [], commentsComplete: true }],
    reviewThreadCount: 101, reviewThreadsComplete: false,
    timeline: [{ id: "event-1", kind: "enqueued", createdAt: "2026-11-30T10:00:00.000Z", actor: "maintainer", commitSha: null, ref: null, reason: null }],
    timelineComplete: false,
  });
  const projected = projectRepositoryBoardToInflight(board([item], {
    coverage: { openPullRequests: "complete", historyPullRequests: "complete", metadata: "complete", reviewThreads: "partial", timeline: "partial" },
  }));
  const value = projected.prs[0]!;
  assert.equal(value.queue?.position, 2);
  assert.equal(value.queue.etaSeconds, 240);
  assert.equal(value.markers.some((marker) => marker.kind === "enqueued"), true);
  assert.equal(value.reviewThreadsComplete, false);
  assert.equal(value.unresolvedThreads, 1);
  assert.deepEqual(value.needsYou, ["review-threads"]);
  const row = buildInflightRows(projected, Date.parse(generatedAt))[0];
  assert.equal(row?.status.kind, "queued");
  assert.equal(row.forecast.landsAt, null);
});
await test("merged PR without production evidence is not called nothing-to-deploy", () => {
  const item = pr({
    state: "merged", mergedAt: "2026-11-30T11:00:00.000Z", mergeCommitSha: "c".repeat(40),
    timeline: [{ id: "merged-event", kind: "merged", createdAt: "2026-11-30T11:00:00.000Z", actor: "maintainer", commitSha: "c".repeat(40), ref: null, reason: null }],
  });
  const projected = projectRepositoryBoardToInflight(board([item]));
  const row = buildInflightRows(projected, Date.parse(generatedAt))[0];
  assert.equal(row?.status.kind, "merged");
  assert.equal(row.status.fact, "production evidence unavailable");
  assert.equal(row.forecast.landsAt, null);
});

await test("force-pushed head SHA remains visible as a commit marker without inventing a marker for deleted refs", () => {
  const item = pr({ timeline: [
    { id: "force-push", kind: "head-updated", createdAt: "2026-11-30T09:00:00.000Z", actor: "maintainer", commitSha: "d".repeat(40), ref: null, reason: null },
    { id: "deleted-ref", kind: "head-updated", createdAt: "2026-11-30T10:00:00.000Z", actor: "maintainer", commitSha: null, ref: "feature", reason: null },
  ] });
  const markers = projectRepositoryBoardToInflight(board([item])).prs[0]!.markers;
  assert.deepEqual(markers.filter((marker) => marker.kind === "commit"), [
    { kind: "commit", at: "2026-11-30T09:00:00.000Z", label: "ddddddd", ok: true },
  ]);
});

const workflowRun = (overrides: Partial<WorkflowRun> = {}): WorkflowRun => ({
  id: 100, workflowId: 1, name: "Tests", headSha: "a".repeat(40), attempt: 1,
  status: "completed", conclusion: "failure", createdAt: "2026-11-30T09:00:00Z",
  startedAt: "2026-11-30T09:01:00Z", updatedAt: "2026-11-30T11:59:00Z",
  url: "https://github.com/example/project/actions/runs/100/attempts/1",
  jobsCoverage: "complete",
  jobs: [{ id: 1, name: "Tests", status: "completed", conclusion: "failure", createdAt: null, startedAt: "2026-11-30T09:02:00Z", completedAt: "2026-11-30T09:04:00Z", url: null }],
  ...overrides,
});

await test("workflow spans retain attempts and never use updatedAt as their end", () => {
  const original = workflowRun();
  const retry = workflowRun({ attempt: 2, status: "in_progress", conclusion: null, startedAt: "2026-11-30T11:00:00Z", jobs: [] });
  const projected = projectRepositoryBoardToInflight(board([pr({ ci: { runs: [original, retry], coverage: "complete" } })]));
  const spans = projected.prs[0]!.spans;
  assert.equal(spans.length, 2);
  assert.equal(spans[0]?.end, "2026-11-30T09:04:00.000Z");
  assert.equal(spans[0].current, false);
  assert.equal(spans[1]?.current, true);
  assert.notEqual(spans[0].id, spans[1].id);
  assert.equal(spans[1].workflow, null);
  const row = buildInflightRows(projected, Date.parse(generatedAt))[0]!;
  assert.equal(row.status.kind, "checks");
  assert.equal(row.forecast.overdueBy, 0);
  assert.equal(row.forecast.landsAt, null);
});

await test("independent failed workflow cannot be masked by a newer green run", () => {
  const failed = workflowRun();
  const success = workflowRun({
    id: 101, workflowId: 2, conclusion: "success", startedAt: "2026-11-30T10:00:00Z",
    jobs: [{ ...failed.jobs[0]!, id: 2, conclusion: "success", startedAt: "2026-11-30T10:00:00Z", completedAt: "2026-11-30T10:04:00Z" }],
  });
  const projected = projectRepositoryBoardToInflight(board([pr({ ci: { runs: [failed, success], coverage: "complete" } })]));
  assert.equal(buildInflightRows(projected, Date.parse(generatedAt))[0]?.status.kind, "failed");
});

await test("partial jobs, stale heads and queued reruns without attempt timestamps do not invent spans", () => {
  const runs = [
    workflowRun({ jobsCoverage: "partial" }),
    workflowRun({ id: 101, headSha: "b".repeat(40) }),
    workflowRun({ id: 102, attempt: 2, status: "queued", startedAt: null, conclusion: null, jobs: [] }),
  ];
  const projected = projectRepositoryBoardToInflight(board([pr({ ci: { runs, coverage: "partial" } })]));
  assert.deepEqual(projected.prs[0]?.spans, []);
  const row = buildInflightRows(projected, Date.parse(generatedAt))[0];
  assert.equal(row?.status.kind, "failed");
  assert.match(row.status.fact ?? "", /Tests/);
});

await test("missing agent and production evidence is not presented as confirmed absence", () => {
  const failed = pr({ ci: { runs: [workflowRun()], coverage: "complete" } });
  const merged = pr({ number: 8, state: "merged", mergedAt: "2026-11-30T11:00:00Z" });
  const projected = projectRepositoryBoardToInflight(board([failed, merged]));
  const rows = buildInflightRows(projected, Date.parse(generatedAt));
  assert.equal(rows[0]?.status.kind, "failed");
  assert.equal(summarizeInflightRows(rows).needYou.failing, 0);
  assert.match(agentAbsence(undefined, rows[0].pr).short, /incomplete/);
  assert.match(waitingOn(rows[0].status, false, rows[0].pr) ?? "", /unknown/);
  assert.match(statusMeaning(rows[1]!.status, rows[1]!.pr), /incomplete/);
});

await test("complete transcript scans without process evidence never claim an unattended failure", () => {
  const failed = pr({ ci: { runs: [workflowRun()], coverage: "complete" } });
  for (const localProcesses of [undefined, "unavailable"] as const) {
    const projected = projectRepositoryBoardToInflight(board([failed], {
      coverage: {
        openPullRequests: "complete", historyPullRequests: "complete", metadata: "complete",
        reviewThreads: "complete", timeline: "complete", localWorktrees: "complete",
        localSessions: "complete", ...(localProcesses === undefined ? {} : { localProcesses }),
      },
      localSessions: [], localProcesses: [],
    }));
    const rows = buildInflightRows(projected, Date.parse(generatedAt));
    assert.equal(projected.evidenceCoverage?.agents, "partial");
    assert.equal(rows[0]?.pr.evidenceCoverage?.agents, "partial");
    assert.equal(summarizeInflightRows(rows).needYou.failing, 0);
    assert.match(agentAbsence(undefined, rows[0].pr).short, /incomplete/);
    assert.match(waitingOn(rows[0].status, false, rows[0].pr) ?? "", /unknown/);
  }
});

await test("retained stale CI attempts are history and never a current failure", () => {
  const failed = pr({ ci: { runs: [workflowRun()], coverage: "partial", stale: true } });
  const projected = projectRepositoryBoardToInflight(board([failed]));
  const row = buildInflightRows(projected, Date.parse(generatedAt))[0]!;
  assert.equal(row.pr.spans[0]?.current, false);
  assert.notEqual(row.status.kind, "failed");
  assert.equal(row.forecast.landsAt, null);
});

await test("native worktree observations require exact repository and branch identity and verified tracking SHA", () => {
  const item = pr({ headRepositoryId: "repo-node" });
  const localWorktree = {
    worktreeId: "local-worktree", label: "worktree", branch: item.headBranch,
    headSha: "b".repeat(40), upstream: { ref: "origin/feature", sha: item.headSha, ahead: 2 },
    uncommitted: 3, observedAt: generatedAt,
  };
  const value = projectRepositoryBoardToInflight(board([item, pr({ number: 8 })], { localWorktree }));
  assert.equal(value.prs[0]?.local?.unpushed, 2);
  assert.equal(value.prs[0].local?.uncommitted, 3);
  assert.equal(value.prs[0].local?.behindMaster, null);
  assert.equal(value.prs[0].local?.mergeChecked, false);
  assert.equal(value.prs[1]?.local, null);
  const stale = projectRepositoryBoardToInflight(board([item], { localWorktree: {
    ...localWorktree, upstream: { ...localWorktree.upstream, sha: "c".repeat(40) },
  } }));
  assert.equal(stale.prs[0]?.local?.unpushed, null);
  assert.equal(stale.prs[0].local?.trackingVerified, false);
});

await test("stack relations require an exact destination-repository base branch and SHA", () => {
  const parent = pr({ number: 1, nodeId: "p1", headRepositoryId: "repo-node", headBranch: "parent", headSha: "c".repeat(40) });
  const child = pr({ number: 2, nodeId: "p2", baseBranch: "parent", baseSha: parent.headSha });
  const wrongSha = pr({ number: 3, nodeId: "p3", baseBranch: "parent", baseSha: "d".repeat(40) });
  const fork = pr({ number: 4, nodeId: "p4", headBranch: "parent", headSha: parent.headSha });
  const projected = projectRepositoryBoardToInflight(board([parent, child, wrongSha, fork]));
  assert.equal(projected.prs[1]?.stackParent, 1);
  assert.deepEqual(projected.prs[0]?.stackChildren, [2]);
  assert.equal(projected.prs[2]?.stackParent, null);
  const ambiguous = projectRepositoryBoardToInflight(board([parent, child, { ...parent, number: 5, nodeId: "p5" }]));
  assert.equal(ambiguous.prs[1]?.stackParent, null);
});

await test("cyclic and default-branch stack links are withheld", () => {
  const a = pr({ number: 1, headRepositoryId: "repo-node", headBranch: "a", headSha: "a".repeat(40), baseBranch: "b", baseSha: "b".repeat(40) });
  const b = pr({ number: 2, headRepositoryId: "repo-node", headBranch: "b", headSha: "b".repeat(40), baseBranch: "a", baseSha: a.headSha });
  const projected = projectRepositoryBoardToInflight(board([a, b]));
  assert.ok(projected.prs.every((item) => item.stackParent === null && item.stackChildren.length === 0));
  const main = pr({ number: 3, headRepositoryId: "repo-node", headBranch: "main", headSha: a.baseSha! });
  const defaultChild = pr({ number: 4, baseBranch: "main", baseSha: main.headSha });
  assert.equal(projectRepositoryBoardToInflight(board([main, defaultChild])).prs[1]?.stackParent, null);
});

await test("exact merge commit CI appears as build evidence, never as deployment", () => {
  const mergeCommitSha = "c".repeat(40);
  const merged = pr({ state: "merged", mergedAt: "2026-11-30T10:00:00Z", mergeCommitSha,
    ci: { coverage: "complete", runs: [
      workflowRun({ headSha: mergeCommitSha, event: "push", headBranch: "main", status: "in_progress", conclusion: null,
        createdAt: "2026-11-30T10:01:00Z", startedAt: "2026-11-30T10:02:00Z", jobs: [] }),
      workflowRun({ id: 101, headSha: "d".repeat(40), event: "push", headBranch: "main" }),
    ] },
  });
  const projected = projectRepositoryBoardToInflight(board([merged]));
  const row = buildInflightRows(projected, Date.parse(generatedAt))[0]!;
  assert.deepEqual(row.pr.spans.map((span) => span.kind), ["verify"]);
  assert.equal(row.status.kind, "building");
  assert.equal(row.pr.shippedBy, null);
  assert.equal(row.forecast.landsAt, null);
  assert.match(statusMeaning(row.status, row.pr), /Deployment has not been established/);
});

await test("24-hour PR-time buckets union overlapping workflows, clip history and preserve parallel PR time", () => {
  const rows = projectRepositoryBoardToInflight(board([pr(), pr({ number: 8 })])).prs;
  const first = rows[0]!;
  const second = rows[1]!;
  first.spans = [
    { kind: "checks", start: "2026-11-30T08:00:00Z", end: "2026-11-30T10:00:00Z", outcome: "failure", label: "CI A" },
    { kind: "checks", start: "2026-11-30T09:00:00Z", end: "2026-11-30T11:00:00Z", outcome: "success", label: "CI B" },
    { kind: "queue", start: "2026-11-30T10:30:00Z", end: "2026-11-30T11:30:00Z", outcome: "success", label: "Queue" },
  ];
  second.spans = [
    { kind: "checks", start: "2026-11-29T11:00:00Z", end: "2026-11-29T13:00:00Z", outcome: "success", label: "Previous day" },
    { kind: "checks", start: "2026-11-30T09:00:00Z", end: "2026-11-30T10:00:00Z", outcome: "success", label: "CI" },
  ];
  const result = inflightTimeSplit(rows, Date.parse(generatedAt));
  assert.equal(result.parts.find((part) => part.bucket === "checks")?.ms, 4.5 * 3_600_000);
  assert.equal(result.parts.find((part) => part.bucket === "queue")?.ms, 3_600_000);
  assert.equal(result.totalMs, 5.5 * 3_600_000);
});

await test("stale historical failure does not claim unobserved red waiting time", () => {
  const rows = projectRepositoryBoardToInflight(board([pr()])).prs;
  rows[0]!.spans = [{ kind: "checks", start: "2026-11-30T08:00:00Z", end: "2026-11-30T09:00:00Z", outcome: "failure", label: "Old CI", current: false }];
  const result = inflightTimeSplit(rows, Date.parse(generatedAt));
  assert.equal(result.totalMs, 3_600_000);
  assert.ok(result.parts.every((part) => part.bucket !== "red"));
});

await test("external status failure without timestamps overrides green workflow evidence without inventing spans", () => {
  const item = pr({ ci: { coverage: "complete", checksCoverage: "complete", runs: [],
    checks: [{ id: "external", context: "status:external", name: "External CI", headSha: "a".repeat(40), status: "completed", conclusion: "failure", startedAt: null, completedAt: null, url: null, source: "status" }] } });
  const projected = projectRepositoryBoardToInflight(board([item]));
  const row = buildInflightRows(projected, Date.parse(generatedAt))[0]!;
  assert.equal(row.status.kind, "failed");
  assert.match(row.status.fact ?? "", /External CI/);
  assert.deepEqual(row.pr.spans, []);
  assert.equal(row.forecast.landsAt, null);
  const stale = projectRepositoryBoardToInflight(board([{ ...item, ci: { ...item.ci!, stale: true } }]));
  assert.notEqual(buildInflightRows(stale, Date.parse(generatedAt))[0]?.status.kind, "failed");
});

await test("ready-to-queue requires a fresh provider-clean state and complete exact-head CI", () => {
  const success = workflowRun({ conclusion: "success", jobs: [{ ...workflowRun().jobs[0]!, conclusion: "success" }] });
  const ci = { coverage: "complete" as const, checksCoverage: "complete" as const, mergeStateConfirmed: true, runs: [success],
    checks: [{ id: "status", context: "status:external", name: "CI", headSha: "a".repeat(40), status: "completed" as const, conclusion: "success" as const, startedAt: null, completedAt: null, url: null, source: "status" as const }] };
  const item = pr({ ci });
  const row = buildInflightRows(projectRepositoryBoardToInflight(board([item])), Date.parse(generatedAt))[0]!;
  assert.equal(row.status.kind, "green");
  assert.deepEqual(row.pr.needsYou, ["ready-to-merge"]);
  assert.equal(row.pr.spans.some((span) => span.kind === "ready"), false);
  for (const changed of [
    pr({ ci: { ...ci, mergeStateConfirmed: false } }),
    pr({ ci: { ...ci, checksCoverage: "partial" } }),
    pr({ ci: { ...ci, stale: true } }),
    pr({ ci, draft: true }),
    pr({ ci, reviewThreadsComplete: false }),
    pr({ ci: { ...ci, runs: [{ ...success, jobs: [] }] } }),
  ]) {assert.notEqual(buildInflightRows(projectRepositoryBoardToInflight(board([changed])), Date.parse(generatedAt))[0]?.status.kind, "green");}
});

await test("a successful reported deployment never establishes current production identity", () => {
  const mergeSha = "c".repeat(40);
  const merged = pr({ state: "merged", mergedAt: "2026-11-30T10:00:00Z", mergeCommitSha: mergeSha,
    ci: { coverage: "complete", runs: [], deployments: { coverage: "complete", items: [
      { id: 1, sha: mergeSha, environment: "staging", createdAt: "2026-11-30T10:30:00Z", coverage: "complete", statuses: [{ id: 2, state: "success", createdAt: "2026-11-30T11:00:00Z" }] },
    ] } },
  });
  const row = buildInflightRows(projectRepositoryBoardToInflight(board([merged])), Date.parse(generatedAt))[0]!;
  assert.equal(row.status.kind, "merged");
  assert.equal(row.pr.deploymentReports?.[0]?.state, "success");
  assert.equal(row.pr.shippedBy, null);
  assert.equal(row.forecast.landsAt, null);
});

await test("local default-branch distance requires the exact provider base SHA and branch", () => {
  const item = pr({ headRepositoryId: "repo-node" });
  const observation = {
    worktreeId: "local-worktree", label: "worktree", branch: item.headBranch,
    headSha: "a".repeat(40), upstream: null, uncommitted: 0, observedAt: generatedAt,
    defaultBase: { ref: "origin/main", sha: item.baseSha!, behind: 3 },
  };
  const local = projectRepositoryBoardToInflight(board([item], { localWorktree: observation })).prs[0]?.local;
  assert.equal(local?.behindMaster, 3);
  for (const base of [
    { ...observation.defaultBase, sha: "f".repeat(40) },
    { ...observation.defaultBase, ref: "origin/other" },
  ]) {assert.equal(projectRepositoryBoardToInflight(board([item], { localWorktree: { ...observation, defaultBase: base } })).prs[0]?.local?.behindMaster, null);}
});

await test("conflict preview is native, bound to both exact commits and the provider base", () => {
  const item = pr({ headRepositoryId: "repo-node" });
  const localWorktree = {
    worktreeId: "local-worktree", label: "worktree", branch: item.headBranch,
    headSha: "a".repeat(40), upstream: null, uncommitted: 2, observedAt: generatedAt,
    defaultBase: { ref: "origin/main", sha: item.baseSha!, behind: 3 },
    conflictPreview: { headSha: "a".repeat(40), baseSha: item.baseSha!, paths: ["src/file.ts"] },
  };
  const local = projectRepositoryBoardToInflight(board([item], { localWorktree })).prs[0]?.local;
  assert.equal(local?.mergeChecked, true);
  assert.deepEqual(local.conflicts, ["src/file.ts"]);
  for (const conflictPreview of [
    { ...localWorktree.conflictPreview, headSha: "e".repeat(40) },
    { ...localWorktree.conflictPreview, baseSha: "f".repeat(40) },
  ]) {
    const stale = projectRepositoryBoardToInflight(board([item], { localWorktree: { ...localWorktree, conflictPreview } })).prs[0]?.local;
    assert.equal(stale?.mergeChecked, false);
    assert.deepEqual(stale.conflicts, []);
  }
});

await test("local session activity is scoped to a unique tracked PR and does not establish a running agent", () => {
  const item = pr({ headRepositoryId: "repo-node" });
  const localWorktree = {
    worktreeId: "local-worktree", label: "worktree", branch: item.headBranch,
    headSha: item.headSha, upstream: { ref: "origin/feature", sha: item.headSha, ahead: 0 },
    uncommitted: 0, observedAt: generatedAt,
  };
  const activity = {
    id: "session-one",
    worktreeId: localWorktree.worktreeId,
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
    lastWords: { role: "agent" as const, text: "Implemented the board.", at: "2026-11-30T10:05:00Z" },
    recent: [
      { role: "user" as const, text: "Implement the board", at: "2026-11-30T10:00:00Z" },
      { role: "agent" as const, text: "Implemented the board.", at: "2026-11-30T10:05:00Z" },
    ],
    activityState: null,
    costUsd: 0.12,
    tokens: 12_345,
    contextPct: 42,
    events: [
      { kind: "commit" as const, branch: item.headBranch, at: "2026-11-30T10:01:00Z", label: "git commit", ok: true, durationMs: 2_000 },
      { kind: "push" as const, branch: item.headBranch, at: "2026-11-30T10:02:00Z", label: "git push", ok: false, durationMs: 3_000 },
      { kind: "gate" as const, branch: item.headBranch, at: "2026-11-30T10:03:00Z", label: "tests", ok: true, durationMs: 4_000 },
    ],
    observedAt: generatedAt,
  };
  const projected = projectRepositoryBoardToInflight(board([item], { localWorktree, localSessions: [activity] }));
  const legacyCollection = projectRepositoryBoardToInflight(board([item], {
    localWorktree, localWorktrees: [], localSessions: [activity],
  }));
  assert.equal(legacyCollection.sessions.length, 1);
  assert.equal(legacyCollection.prs[0]?.sessionIds.length, 1);
  assert.equal(projected.sessions[0]?.state, "unknown");
  assert.equal(projected.prs[0]?.sessionIds.length, 1);
  assert.equal(projected.prs[0].evidenceCoverage?.agents, "partial");
  assert.deepEqual(projected.sessions[0].recent, [
    { role: "user", text: "Implement the board", at: "2026-11-30T10:00:00.000Z" },
    { role: "agent", text: "Implemented the board.", at: "2026-11-30T10:05:00.000Z" },
  ]);
  assert.equal(projected.sessions[0].title, "Implement the board");
  assert.equal(projected.sessions[0].tool, "claude-code");
  assert.equal(projected.sessions[0].model, "claude-sonnet");
  assert.equal(projected.sessions[0].costUsd, 0.12);
  assert.equal(projected.sessions[0].tokens, 12_345);
  assert.equal(projected.sessions[0].contextPct, 42);
  assert.deepEqual(projected.sessions[0].branchActivity[item.headBranch], [
    ["2026-11-30T10:00:00.000Z", "2026-11-30T10:05:00.000Z"],
  ]);
  assert.deepEqual(projected.prs[0].markers.filter((marker) => ["commit", "push", "gate"].includes(marker.kind))
    .map((marker) => [marker.kind, marker.label, marker.ok]), [
      ["commit", "git commit", true],
      ["push", "git push", false],
      ["gate", "tests", true],
    ]);
  const windowed = projectRepositoryBoardToInflight(board([item], {
    windowStart: "2026-11-30T10:02:30.000Z", localWorktree, localSessions: [activity],
  }));
  assert.deepEqual(windowed.prs[0]?.markers.filter((marker) => ["commit", "push", "gate"].includes(marker.kind))
    .map((marker) => marker.kind), ["gate"]);
  const other = { ...activity, worktreeId: "other-worktree" };
  assert.equal(projectRepositoryBoardToInflight(board([item], { localWorktree, localSessions: [other] })).sessions.length, 0);
  const staleUpstream = {
    ...localWorktree,
    upstream: { ref: "origin/feature", sha: "f".repeat(40), ahead: 0 },
  };
  const unverifiedBranch = projectRepositoryBoardToInflight(board([item], {
    localWorktree: staleUpstream, localWorktrees: [staleUpstream], localSessions: [activity],
  }));
  assert.equal(unverifiedBranch.sessions.length, 0);
  assert.equal(unverifiedBranch.prs[0]?.sessionIds.length, 0);
  assert.equal(unverifiedBranch.prs[0].markers.some((marker) => marker.kind === "commit"), false);
  const anotherWorktree = { ...localWorktree, worktreeId: "other-tracked-worktree" };
  const independentlyTracked = projectRepositoryBoardToInflight(board([item], {
    localWorktree: staleUpstream,
    localWorktrees: [staleUpstream, anotherWorktree],
    localSessions: [activity],
  }));
  assert.equal(independentlyTracked.sessions.length, 0);
  assert.deepEqual(independentlyTracked.prs[0]?.markers.filter((marker) =>
    ["commit", "push", "gate"].includes(marker.kind)), []);
  assert.equal(projectRepositoryBoardToInflight(board([item, { ...item, number: 8 }], { localWorktree, localSessions: [activity] })).sessions.length, 0);
  const stale = { ...activity, observedAt: "2026-11-30T11:57:59Z" };
  assert.equal(projectRepositoryBoardToInflight(board([item], { localWorktree, localSessions: [stale] })).sessions.length, 0);
  const future = { ...activity, observedAt: "2026-11-30T12:00:06Z" };
  assert.equal(projectRepositoryBoardToInflight(board([item], { localWorktree, localSessions: [future] })).sessions.length, 0);
});

await test("only fresh running sessions contribute transcript-backed pending commands", () => {
  const item = pr({ headRepositoryId: "repo-node" });
  const localWorktree = {
    worktreeId: "local-worktree", label: "worktree", branch: item.headBranch,
    headSha: item.headSha, upstream: { ref: `origin/${item.headBranch}`, sha: item.headSha, ahead: 0 },
    uncommitted: 0, observedAt: generatedAt,
  };
  const activity = [["2026-11-30T11:50:00Z", "2026-11-30T11:59:00Z"]] as const;
  const commandSession = {
    id: "session-command", worktreeId: localWorktree.worktreeId, tool: "claude-code" as const,
    title: "Local session", folder: "worktree", branch: item.headBranch, state: "running" as const, model: null,
    start: activity[0][0], end: activity[0][1], activity,
    branchActivity: { [item.headBranch]: activity }, lastWords: null, recent: [], activityState: "tool" as const,
    costUsd: null, tokens: null, contextPct: null, observedAt: generatedAt,
    commands: [{ command: "quality check", branch: item.headBranch, startedAt: "2026-11-30T11:58:00Z" }],
  };
  const coverage = {
    openPullRequests: "complete" as const, historyPullRequests: "complete" as const,
    metadata: "complete" as const, reviewThreads: "complete" as const, timeline: "complete" as const,
    localWorktrees: "complete" as const, localSessions: "complete" as const,
  };
  const running = projectRepositoryBoardToInflight(board([item], {
    coverage, localWorktree, localWorktrees: [localWorktree], localSessions: [commandSession],
  }));
  assert.deepEqual(running.prs[0]?.local?.agentCommands, [
    { command: "quality check", startedAt: "2026-11-30T11:58:00Z" },
  ]);
  assert.equal(running.prs[0].evidenceCoverage?.agents, "partial");
  const stale = projectRepositoryBoardToInflight(board([item], {
    coverage, localWorktree, localWorktrees: [localWorktree],
    localSessions: [{ ...commandSession, state: "unknown" as const }],
  }));
  assert.deepEqual(stale.prs[0]?.local?.agentCommands, []);
  const unverifiedWorktree = {
    ...localWorktree, upstream: { ...localWorktree.upstream, sha: "f".repeat(40) },
  };
  const unverified = projectRepositoryBoardToInflight(board([item], {
    coverage, localWorktree: unverifiedWorktree, localWorktrees: [unverifiedWorktree],
    localSessions: [commandSession],
  }));
  assert.equal(unverified.prs[0]?.local?.trackingVerified, false);
  assert.deepEqual(unverified.prs[0].local?.agentCommands, []);
});

await test("fresh native process observations are scoped to the exact worktree and keep host identity private", () => {
  const item = pr({ headRepositoryId: "repo-node" });
  const localWorktree = {
    worktreeId: "local-worktree", label: "worktree", branch: item.headBranch,
    headSha: item.headSha, upstream: { ref: `origin/${item.headBranch}`, sha: item.headSha, ahead: 0 },
    uncommitted: 0, observedAt: "2026-11-30T11:58:00Z",
  };
  const valid = {
    id: "pid-12345-start", worktreeId: localWorktree.worktreeId,
    tool: "claude-code" as const, branch: item.headBranch, folder: "src/features",
    command: "pnpm test --filter pr-monitor", pid: 12345,
    startedAt: "2026-11-30T11:58:30Z", observedAt: "2026-11-30T11:59:30Z", source: "os" as const,
  };
  const rejected = [
    { ...valid, id: "wrong-worktree", worktreeId: "other-worktree" },
    { ...valid, id: "wrong-branch", branch: "another-branch" },
    { ...valid, id: "invalid-pid", pid: 0 },
    { ...valid, id: "stale", observedAt: "2026-11-30T11:57:59Z" },
    { ...valid, id: "future-observation", observedAt: "2026-11-30T12:00:06Z" },
    { ...valid, id: "before-pr", startedAt: "2026-11-29T09:59:59Z" },
    { ...valid, id: "future-start", startedAt: "2026-11-30T12:00:01Z" },
    { ...valid, id: "empty-command", command: "  " },
  ];
  const coverage = {
    openPullRequests: "complete" as const, historyPullRequests: "complete" as const,
    metadata: "complete" as const, reviewThreads: "complete" as const, timeline: "complete" as const,
    localWorktrees: "complete" as const, localSessions: "unavailable" as const, localProcesses: "complete" as const,
  };
  const projected = projectRepositoryBoardToInflight(board([item], {
    coverage, localWorktree, localWorktrees: [localWorktree], localProcesses: [valid, ...rejected],
  }));
  assert.deepEqual(projected.prs[0]?.local?.agentCommands, [
    { command: "claude-code: pnpm test --filter pr-monitor", startedAt: valid.startedAt },
  ]);
  assert.equal(projected.prs[0].evidenceCoverage?.agents, "complete");
  assert.equal(projected.sources.localAt, valid.observedAt);
  const serialized = JSON.stringify(projected);
  assert.equal(serialized.includes('"pid":12345'), false);
  assert.equal(serialized.includes(valid.id), false);
  assert.equal(serialized.includes(valid.folder), false);
  const unverifiedWorktree = {
    ...localWorktree, upstream: { ...localWorktree.upstream, sha: "f".repeat(40) },
  };
  const unverified = projectRepositoryBoardToInflight(board([item], {
    coverage, localWorktree: unverifiedWorktree, localWorktrees: [unverifiedWorktree],
    localProcesses: [valid],
  }));
  assert.equal(unverified.prs[0]?.local?.trackingVerified, false);
  assert.deepEqual(unverified.prs[0].local?.agentCommands, []);
});

await test("native process commands are deduplicated, bounded, and contribute partial evidence when coverage is incomplete", () => {
  const item = pr({ headRepositoryId: "repo-node" });
  const localWorktree = {
    worktreeId: "local-worktree", label: "worktree", branch: item.headBranch,
    headSha: item.headSha, upstream: { ref: `origin/${item.headBranch}`, sha: item.headSha, ahead: 0 },
    uncommitted: 0, observedAt: generatedAt,
  };
  const base = {
    worktreeId: localWorktree.worktreeId, tool: "claude-code" as const,
    branch: item.headBranch, folder: "worktree", pid: 100,
    observedAt: generatedAt, source: "os" as const,
  };
  const first = {
    ...base, id: "process-0", command: "command-0", startedAt: "2026-11-30T11:40:00Z",
  };
  const duplicate = { ...first, id: "process-duplicate", pid: 999 };
  const deduped = projectRepositoryBoardToInflight(board([item], {
    localWorktree, localWorktrees: [localWorktree], localProcesses: [first, duplicate],
  }));
  assert.deepEqual(deduped.prs[0]?.local?.agentCommands, [
    { command: "claude-code: command-0", startedAt: first.startedAt },
  ]);
  const many = Array.from({ length: 12 }, (_, index) => ({
    ...base,
    id: `process-${index}`,
    pid: 100 + index,
    command: `command-${index}-${"x".repeat(100)}`,
    startedAt: new Date(Date.parse("2026-11-30T11:40:00Z") + index * 1_000).toISOString(),
  }));
  const limited = projectRepositoryBoardToInflight(board([item], {
    localWorktree, localWorktrees: [localWorktree], localProcesses: many,
  }));
  const commands = limited.prs[0]?.local?.agentCommands ?? [];
  assert.equal(commands.length, 10);
  assert.ok(commands.every((command) => command.command.length <= 80));
  const partial = projectRepositoryBoardToInflight(board([item], {
    coverage: {
      openPullRequests: "complete", historyPullRequests: "complete", metadata: "complete",
      reviewThreads: "complete", timeline: "complete", localWorktrees: "complete",
      localSessions: "unavailable", localProcesses: "unavailable",
    },
    localWorktree, localWorktrees: [localWorktree], localProcesses: [first],
  }));
  assert.equal(partial.prs[0]?.evidenceCoverage?.agents, "partial");
});

await test("local sessions and worktree evidence project independently for multiple PR branches", () => {
  const first = pr({ number: 7, headRepositoryId: "repo-node", headBranch: "feature", headSha: "a".repeat(40) });
  const second = pr({ number: 8, headRepositoryId: "repo-node", headBranch: "second", headSha: "d".repeat(40) });
  const firstWorktree = {
    worktreeId: "worktree-feature", label: "feature-worktree", branch: "feature",
    headSha: first.headSha, upstream: { ref: "origin/feature", sha: first.headSha, ahead: 0 },
    uncommitted: 1, observedAt: generatedAt,
  };
  const secondWorktree = {
    worktreeId: "worktree-second", label: "second-worktree", branch: "second",
    headSha: second.headSha, upstream: { ref: "origin/second", sha: second.headSha, ahead: 1 },
    uncommitted: 2, observedAt: generatedAt,
  };
  const firstActivity = [["2026-11-30T10:00:00Z", "2026-11-30T10:05:00Z"]] as const;
  const secondActivity = [["2026-11-30T11:00:00Z", "2026-11-30T11:05:00Z"]] as const;
  const firstSession = {
    id: "session-feature", worktreeId: firstWorktree.worktreeId, tool: "claude-code" as const,
    title: "Feature work", folder: "repo", branch: "feature", state: "unknown" as const, model: null,
    start: firstActivity[0][0], end: firstActivity[0][1], activity: firstActivity,
    branchActivity: { feature: firstActivity, second: firstActivity }, lastWords: null, recent: [], activityState: null,
    costUsd: null, tokens: null, contextPct: null, linkedPullRequestNumbers: [7, 8],
    events: [{
      kind: "gate" as const, branch: "second", at: "2026-11-30T11:02:00Z",
      label: "tests", ok: true, durationMs: 2_000,
    }],
    observedAt: generatedAt,
  };
  const secondSession = {
    id: "session-second", worktreeId: secondWorktree.worktreeId, tool: "opencode" as const,
    title: "Second work", folder: "repo", branch: "second", state: "unknown" as const, model: null,
    start: secondActivity[0][0], end: secondActivity[0][1], activity: secondActivity,
    branchActivity: { second: secondActivity }, lastWords: null, recent: [], activityState: null,
    costUsd: null, tokens: null, contextPct: null, linkedPullRequestNumbers: [8], observedAt: generatedAt,
  };
  const projected = projectRepositoryBoardToInflight(board([first, second], {
    coverage: {
      openPullRequests: "complete", historyPullRequests: "complete", metadata: "complete",
      reviewThreads: "complete", timeline: "complete", localWorktrees: "complete", localSessions: "complete",
      localProcesses: "complete",
    },
    localWorktree: firstWorktree,
    localWorktrees: [firstWorktree, secondWorktree],
    localSessions: [firstSession, secondSession],
  }));
  assert.equal(projected.sessions.length, 2);
  assert.equal(projected.prs[0]?.sessionIds.length, 1);
  assert.equal(projected.prs[1]?.sessionIds.length, 2);
  assert.equal(projected.evidenceCoverage?.agents, "complete");
  assert.equal(projected.prs[0].evidenceCoverage?.agents, "complete");
  assert.equal(projected.prs[1].evidenceCoverage?.agents, "complete");
  assert.equal(projected.prs[0].local?.worktree, "feature-worktree");
  assert.equal(projected.prs[1].local?.worktree, "second-worktree");
  assert.equal(projected.prs[1].local?.unpushed, 1);
  assert.deepEqual(projected.prs[1].markers.filter((marker) => marker.kind === "gate")
    .map((marker) => [marker.label, marker.ok]), [["tests", true]]);
});

await test("current failure remains visible when job completion geometry is unavailable", () => {
  const item = pr({ ci: { coverage: "partial", runs: [workflowRun({ jobsCoverage: "partial", jobs: [] })] } });
  const row = buildInflightRows(projectRepositoryBoardToInflight(board([item])), Date.parse(generatedAt))[0]!;
  assert.equal(row.status.kind, "failed");
  assert.equal(row.pr.spans.length, 0);
  assert.equal(row.pr.workflowReports?.[0]?.conclusion, "failure");
  const retry = pr({ ci: { coverage: "partial", runs: [
    workflowRun({ jobsCoverage: "partial", jobs: [] }),
    workflowRun({ attempt: 2, status: "queued", conclusion: null, startedAt: "2026-11-30T09:01:00Z", jobs: [], jobsCoverage: "unavailable" }),
  ] } });
  const pending = buildInflightRows(projectRepositoryBoardToInflight(board([retry])), Date.parse(generatedAt))[0]!;
  assert.equal(pending.status.kind, "checks");
  assert.equal(pending.pr.spans.length, 0);
  assert.equal(pending.pr.workflowReports?.[0]?.status, "queued");
  assert.equal(pending.forecast.landsAt, null);
});

await test("selected target observes an exact healthy merge commit without inventing deployment time", () => {
  const mergeSha = "c".repeat(40);
  const item = pr({ state: "merged", mergedAt: "2026-11-30T10:00:00Z", mergeCommitSha: mergeSha });
  const production = { environment: "production", observedAt: generatedAt,
    health: { commit: mergeSha, healthy: true, observedAt: generatedAt }, registry: null };
  const snapshot = projectRepositoryBoardToInflight(board([item], { production }));
  const row = buildInflightRows(snapshot, Date.parse(generatedAt))[0]!;
  assert.equal(row.status.kind, "live");
  assert.equal(row.pr.shippedBy, null);
  assert.equal(row.pr.spans.some((s) => s.kind === "deploy"), false);
  assert.equal(row.forecast.landsAt, null);
  assert.equal(summarizeInflightRows([row]).landed, 1);
  for (const health of [
    { ...production.health, commit: "d".repeat(40) },
    { ...production.health, healthy: false },
    { ...production.health, observedAt: "2026-11-30T11:50:00Z" },
  ]) {
    const other = projectRepositoryBoardToInflight(board([item], { production: { ...production, health } }));
    assert.notEqual(buildInflightRows(other, Date.parse(generatedAt))[0]?.status.kind, "live");
  }
});

await test("registry latest remains registry evidence rather than production health", () => {
  const mergeSha = "c".repeat(40);
  const manifest = { digest: "sha256:" + "d".repeat(64), revision: null, platforms: ["linux/amd64"], sizeBytes: 100, createdAt: null };
  const snapshot = projectRepositoryBoardToInflight(board([
    pr({ state: "merged", mergedAt: "2026-11-30T10:00:00Z", mergeCommitSha: mergeSha }),
  ], { production: { environment: "production", observedAt: generatedAt, health: null,
    registry: { image: "example/project", commit: mergeSha, tag: mergeSha, candidate: manifest, latest: manifest, commitMatch: "tag-only", relation: "same-digest" } } }));
  assert.equal(snapshot.registry.builds[mergeSha]?.[0]?.observationState, "registry-latest");
  assert.equal(snapshot.registry.builds[mergeSha][0].live, false);
  assert.equal(snapshot.registry.live[0]?.source, "registry");
  assert.notEqual(buildInflightRows(snapshot, Date.parse(generatedAt))[0]?.status.kind, "live");
});

await test("native publication preserves GitHub source time and ignores pre-merge health observations", () => {
  const mergeSha = "c".repeat(40);
  const githubObservedAt = "2026-11-30T11:59:40Z";
  const item = pr({ state: "merged", mergedAt: "2026-11-30T11:59:30Z", mergeCommitSha: mergeSha });
  const source = board([item], {
    githubObservedAt,
    production: {
      environment: "production", observedAt: generatedAt,
      health: { commit: mergeSha, healthy: true, observedAt: "2026-11-30T11:59:20Z" },
      registry: null,
    },
  });
  const projected = projectRepositoryBoardToInflight(source);
  assert.equal(projected.sources.githubAt, githubObservedAt);
  assert.equal(projected.prs[0]?.productionEvidence?.state, "unknown");
  assert.notEqual(buildInflightRows(projected, Date.parse(generatedAt))[0]?.status.kind, "live");
});

await test("native production observations expire against wall clock without mutating historical evidence or timeline time", () => {
  const mergeSha = "c".repeat(40);
  const manifest = { digest: "sha256:" + "d".repeat(64), revision: mergeSha, platforms: ["linux/amd64"], sizeBytes: 100, createdAt: null };
  const snapshot = projectRepositoryBoardToInflight(board([
    pr({ state: "merged", mergedAt: "2026-11-30T10:00:00Z", mergeCommitSha: mergeSha }),
  ], { production: { environment: "production", observedAt: generatedAt,
    health: { commit: mergeSha, healthy: true, observedAt: generatedAt },
    registry: { image: "example/project", commit: mergeSha, tag: mergeSha, candidate: manifest, latest: manifest, commitMatch: "revision-matched", relation: "same-digest" } } }));
  const at = Date.parse(generatedAt);
  assert.equal(expireProductionObservation(snapshot, at + 120_000), snapshot);
  const expired = expireProductionObservation(snapshot, at + 120_001);
  assert.equal(expired.generatedAt, snapshot.generatedAt);
  assert.equal(expired.prs[0]?.productionEvidence?.state, "unknown");
  assert.equal(expired.prs[0].productionEvidence?.commit, mergeSha);
  assert.equal(expired.registry.builds[mergeSha]?.[0]?.observationState, "unknown");
  assert.equal(expired.registry.builds[mergeSha][0].live, false);
  assert.equal(expired.registry.live[0]?.healthy, null);
  assert.equal(expired.registry.live[0].status, "last observation expired");
  assert.notEqual(buildInflightRows(expired, at)[0]?.status.kind, "live");
  assert.equal(snapshot.prs[0]?.productionEvidence?.state, "observed-live");
  assert.equal(snapshot.registry.builds[mergeSha]?.[0]?.live, true);
  assert.equal(expireProductionObservation(expired, at + 130_000), expired);
});

await test("a target health observation expires at its own timestamp even without a matching merged row", () => {
  const healthAt = "2026-11-30T11:59:50Z";
  const snapshot = projectRepositoryBoardToInflight(board([], { production: {
    environment: "production", observedAt: generatedAt,
    health: { commit: "c".repeat(40), healthy: true, observedAt: healthAt }, registry: null,
  } }));
  assert.equal(snapshot.registry.live[0]?.observedAt, healthAt);
  const expired = expireProductionObservation(snapshot, Date.parse(healthAt) + 120_001);
  assert.equal(expired.registry.live[0]?.healthy, null);
  assert.equal(expired.registry.live[0].status, "last observation expired");
});
