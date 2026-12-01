import assert from "node:assert/strict";
import { test } from "node:test";
import { projectRepositoryBoardToInflight } from "../../../src/index.js";
import { generatedAt, pr, board, sessionActivity } from "./repository-board-fixtures.js";

await test("local session activity is scoped to a unique tracked PR and does not establish a running agent", () => {
  const item = pr({ headRepositoryId: "repo-node" });
  const localWorktree = {
    worktreeId: "local-worktree",
    label: "worktree",
    branch: item.headBranch,
    headSha: item.headSha,
    upstream: { ref: "origin/feature", sha: item.headSha, ahead: 0 },
    uncommitted: 0,
    observedAt: generatedAt,
  };
  const activity = sessionActivity(item, localWorktree.worktreeId);
  const projected = projectRepositoryBoardToInflight(
    board([item], { localWorktree, localSessions: [activity] }),
  );
  const legacyCollection = projectRepositoryBoardToInflight(
    board([item], {
      localWorktree,
      localWorktrees: [],
      localSessions: [activity],
    }),
  );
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
  assert.deepEqual(
    projected.prs[0].markers
      .filter((marker) => ["commit", "push", "gate"].includes(marker.kind))
      .map((marker) => [marker.kind, marker.label, marker.ok]),
    [
      ["commit", "git commit", true],
      ["push", "git push", false],
      ["gate", "tests", true],
    ],
  );
  const windowed = projectRepositoryBoardToInflight(
    board([item], {
      windowStart: "2026-11-30T10:02:30.000Z",
      localWorktree,
      localSessions: [activity],
    }),
  );
  assert.deepEqual(
    windowed.prs[0]?.markers
      .filter((marker) => ["commit", "push", "gate"].includes(marker.kind))
      .map((marker) => marker.kind),
    ["gate"],
  );
  const other = { ...activity, worktreeId: "other-worktree" };
  assert.equal(
    projectRepositoryBoardToInflight(board([item], { localWorktree, localSessions: [other] }))
      .sessions.length,
    0,
  );
  const staleUpstream = {
    ...localWorktree,
    upstream: { ref: "origin/feature", sha: "f".repeat(40), ahead: 0 },
  };
  const unverifiedBranch = projectRepositoryBoardToInflight(
    board([item], {
      localWorktree: staleUpstream,
      localWorktrees: [staleUpstream],
      localSessions: [activity],
    }),
  );
  assert.equal(unverifiedBranch.sessions.length, 0);
  assert.equal(unverifiedBranch.prs[0]?.sessionIds.length, 0);
  assert.equal(
    unverifiedBranch.prs[0].markers.some((marker) => marker.kind === "commit"),
    false,
  );
  const anotherWorktree = { ...localWorktree, worktreeId: "other-tracked-worktree" };
  const independentlyTracked = projectRepositoryBoardToInflight(
    board([item], {
      localWorktree: staleUpstream,
      localWorktrees: [staleUpstream, anotherWorktree],
      localSessions: [activity],
    }),
  );
  assert.equal(independentlyTracked.sessions.length, 0);
  assert.deepEqual(
    independentlyTracked.prs[0]?.markers.filter((marker) =>
      ["commit", "push", "gate"].includes(marker.kind),
    ),
    [],
  );
  assert.equal(
    projectRepositoryBoardToInflight(
      board([item, { ...item, number: 8 }], { localWorktree, localSessions: [activity] }),
    ).sessions.length,
    0,
  );
  const stale = { ...activity, observedAt: "2026-11-30T11:57:59Z" };
  assert.equal(
    projectRepositoryBoardToInflight(board([item], { localWorktree, localSessions: [stale] }))
      .sessions.length,
    0,
  );
  const future = { ...activity, observedAt: "2026-11-30T12:00:06Z" };
  assert.equal(
    projectRepositoryBoardToInflight(board([item], { localWorktree, localSessions: [future] }))
      .sessions.length,
    0,
  );
});

await test("only fresh running sessions contribute transcript-backed pending commands", () => {
  const item = pr({ headRepositoryId: "repo-node" });
  const localWorktree = {
    worktreeId: "local-worktree",
    label: "worktree",
    branch: item.headBranch,
    headSha: item.headSha,
    upstream: { ref: `origin/${item.headBranch}`, sha: item.headSha, ahead: 0 },
    uncommitted: 0,
    observedAt: generatedAt,
  };
  const activity = [["2026-11-30T11:50:00Z", "2026-11-30T11:59:00Z"]] as const;
  const commandSession = {
    id: "session-command",
    worktreeId: localWorktree.worktreeId,
    tool: "claude-code" as const,
    title: "Local session",
    folder: "worktree",
    branch: item.headBranch,
    state: "running" as const,
    model: null,
    start: activity[0][0],
    end: activity[0][1],
    activity,
    branchActivity: { [item.headBranch]: activity },
    lastWords: null,
    recent: [],
    activityState: "tool" as const,
    costUsd: null,
    tokens: null,
    contextPct: null,
    observedAt: generatedAt,
    commands: [
      { command: "quality check", branch: item.headBranch, startedAt: "2026-11-30T11:58:00Z" },
    ],
  };
  const coverage = {
    openPullRequests: "complete" as const,
    historyPullRequests: "complete" as const,
    metadata: "complete" as const,
    reviewThreads: "complete" as const,
    timeline: "complete" as const,
    localWorktrees: "complete" as const,
    localSessions: "complete" as const,
  };
  const running = projectRepositoryBoardToInflight(
    board([item], {
      coverage,
      localWorktree,
      localWorktrees: [localWorktree],
      localSessions: [commandSession],
    }),
  );
  assert.deepEqual(running.prs[0]?.local?.agentCommands, [
    { command: "quality check", startedAt: "2026-11-30T11:58:00Z" },
  ]);
  assert.equal(running.prs[0].evidenceCoverage?.agents, "partial");
  const stale = projectRepositoryBoardToInflight(
    board([item], {
      coverage,
      localWorktree,
      localWorktrees: [localWorktree],
      localSessions: [{ ...commandSession, state: "unknown" as const }],
    }),
  );
  assert.deepEqual(stale.prs[0]?.local?.agentCommands, []);
  const unverifiedWorktree = {
    ...localWorktree,
    upstream: { ...localWorktree.upstream, sha: "f".repeat(40) },
  };
  const unverified = projectRepositoryBoardToInflight(
    board([item], {
      coverage,
      localWorktree: unverifiedWorktree,
      localWorktrees: [unverifiedWorktree],
      localSessions: [commandSession],
    }),
  );
  assert.equal(unverified.prs[0]?.local?.trackingVerified, false);
  assert.deepEqual(unverified.prs[0].local.agentCommands, []);
});

await test("local sessions and worktree evidence project independently for multiple PR branches", () => {
  const first = pr({
    number: 7,
    headRepositoryId: "repo-node",
    headBranch: "feature",
    headSha: "a".repeat(40),
  });
  const second = pr({
    number: 8,
    headRepositoryId: "repo-node",
    headBranch: "second",
    headSha: "d".repeat(40),
  });
  const firstWorktree = {
    worktreeId: "worktree-feature",
    label: "feature-worktree",
    branch: "feature",
    headSha: first.headSha,
    upstream: { ref: "origin/feature", sha: first.headSha, ahead: 0 },
    uncommitted: 1,
    observedAt: generatedAt,
  };
  const secondWorktree = {
    worktreeId: "worktree-second",
    label: "second-worktree",
    branch: "second",
    headSha: second.headSha,
    upstream: { ref: "origin/second", sha: second.headSha, ahead: 1 },
    uncommitted: 2,
    observedAt: generatedAt,
  };
  const firstActivity = [["2026-11-30T10:00:00Z", "2026-11-30T10:05:00Z"]] as const;
  const secondActivity = [["2026-11-30T11:00:00Z", "2026-11-30T11:05:00Z"]] as const;
  const firstSession = {
    id: "session-feature",
    worktreeId: firstWorktree.worktreeId,
    tool: "claude-code" as const,
    title: "Feature work",
    folder: "repo",
    branch: "feature",
    state: "unknown" as const,
    model: null,
    start: firstActivity[0][0],
    end: firstActivity[0][1],
    activity: firstActivity,
    branchActivity: { feature: firstActivity, second: firstActivity },
    lastWords: null,
    recent: [],
    activityState: null,
    costUsd: null,
    tokens: null,
    contextPct: null,
    linkedPullRequestNumbers: [7, 8],
    events: [
      {
        kind: "gate" as const,
        branch: "second",
        at: "2026-11-30T11:02:00Z",
        label: "tests",
        ok: true,
        durationMs: 2_000,
      },
    ],
    observedAt: generatedAt,
  };
  const secondSession = {
    id: "session-second",
    worktreeId: secondWorktree.worktreeId,
    tool: "opencode" as const,
    title: "Second work",
    folder: "repo",
    branch: "second",
    state: "unknown" as const,
    model: null,
    start: secondActivity[0][0],
    end: secondActivity[0][1],
    activity: secondActivity,
    branchActivity: { second: secondActivity },
    lastWords: null,
    recent: [],
    activityState: null,
    costUsd: null,
    tokens: null,
    contextPct: null,
    linkedPullRequestNumbers: [8],
    observedAt: generatedAt,
  };
  const projected = projectRepositoryBoardToInflight(
    board([first, second], {
      coverage: {
        openPullRequests: "complete",
        historyPullRequests: "complete",
        metadata: "complete",
        reviewThreads: "complete",
        timeline: "complete",
        localWorktrees: "complete",
        localSessions: "complete",
        localProcesses: "complete",
      },
      localWorktree: firstWorktree,
      localWorktrees: [firstWorktree, secondWorktree],
      localSessions: [firstSession, secondSession],
    }),
  );
  assert.equal(projected.sessions.length, 2);
  assert.equal(projected.prs[0]?.sessionIds.length, 1);
  assert.equal(projected.prs[1]?.sessionIds.length, 2);
  assert.equal(projected.evidenceCoverage?.agents, "complete");
  assert.equal(projected.prs[0].evidenceCoverage?.agents, "complete");
  assert.equal(projected.prs[1].evidenceCoverage?.agents, "complete");
  assert.equal(projected.prs[0].local?.worktree, "feature-worktree");
  assert.equal(projected.prs[1].local?.worktree, "second-worktree");
  assert.equal(projected.prs[1].local.unpushed, 1);
  assert.deepEqual(
    projected.prs[1].markers
      .filter((marker) => marker.kind === "gate")
      .map((marker) => [marker.label, marker.ok]),
    [["tests", true]],
  );
});
