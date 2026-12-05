import assert from "node:assert/strict";
import { test } from "node:test";
import {
  agentAbsence,
  buildInflightRows,
  projectRepositoryBoardToInflight,
  summarizeInflightRows,
  waitingOn,
} from "../../../src/index.js";
import { generatedAt, pr, board, workflowRun } from "./repository-board-fixtures.js";

await test("complete transcript scans without process evidence never claim an unattended failure", () => {
  const failed = pr({ ci: { runs: [workflowRun()], coverage: "complete" } });
  for (const localProcesses of [undefined, "unavailable"] as const) {
    const projected = projectRepositoryBoardToInflight(
      board([failed], {
        coverage: {
          openPullRequests: "complete",
          historyPullRequests: "complete",
          metadata: "complete",
          reviewThreads: "complete",
          timeline: "complete",
          localWorktrees: "complete",
          localSessions: "complete",
          ...(localProcesses === undefined ? {} : { localProcesses }),
        },
        localSessions: [],
        localProcesses: [],
      }),
    );
    const rows = buildInflightRows(projected, Date.parse(generatedAt));
    assert.equal(projected.evidenceCoverage?.agents, "partial");
    assert.equal(rows[0]?.pr.evidenceCoverage?.agents, "partial");
    assert.equal(summarizeInflightRows(rows).needYou.failing, 0);
    assert.match(agentAbsence(undefined, rows[0].pr).short, /incomplete/);
    assert.match(waitingOn(rows[0].status, false, rows[0].pr) ?? "", /unknown/);
  }
});

await test("fresh native process observations are scoped to the exact worktree and keep host identity private", () => {
  const item = pr({ headRepositoryId: "repo-node" });
  const localWorktree = {
    worktreeId: "local-worktree",
    label: "worktree",
    branch: item.headBranch,
    headSha: item.headSha,
    upstream: { ref: `origin/${item.headBranch}`, sha: item.headSha, ahead: 0 },
    uncommitted: 0,
    observedAt: "2026-11-30T11:58:00Z",
  };
  const valid = {
    id: "pid-12345-start",
    worktreeId: localWorktree.worktreeId,
    tool: "claude-code" as const,
    branch: item.headBranch,
    folder: "src/features",
    command: "pnpm test --filter pr-monitor",
    pid: 12345,
    startedAt: "2026-11-30T11:58:30Z",
    observedAt: "2026-11-30T11:59:30Z",
    source: "os" as const,
  };
  const rejected = [
    { ...valid, id: "wrong-worktree", worktreeId: "other-worktree" },
    { ...valid, id: "wrong-branch", branch: "another-branch" },
    { ...valid, id: "invalid-pid", pid: 0 },
    { ...valid, id: "stale", observedAt: "2026-11-30T11:57:59Z" },
    { ...valid, id: "future-observation", observedAt: "2026-11-30T12:00:06Z" },
    { ...valid, id: "future-start", startedAt: "2026-11-30T12:00:01Z" },
    { ...valid, id: "empty-command", command: "  " },
  ];
  const coverage = {
    openPullRequests: "complete" as const,
    historyPullRequests: "complete" as const,
    metadata: "complete" as const,
    reviewThreads: "complete" as const,
    timeline: "complete" as const,
    localWorktrees: "complete" as const,
    localSessions: "unavailable" as const,
    localProcesses: "complete" as const,
  };
  const projected = projectRepositoryBoardToInflight(
    board([item], {
      coverage,
      localWorktree,
      localWorktrees: [localWorktree],
      localProcesses: [valid, ...rejected],
    }),
  );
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
    ...localWorktree,
    upstream: { ...localWorktree.upstream, sha: "f".repeat(40) },
  };
  const unverified = projectRepositoryBoardToInflight(
    board([item], {
      coverage,
      localWorktree: unverifiedWorktree,
      localWorktrees: [unverifiedWorktree],
      localProcesses: [valid],
    }),
  );
  assert.equal(unverified.prs[0]?.local?.trackingVerified, false);
  assert.deepEqual(unverified.prs[0].local.agentCommands, []);
});

await test("native process commands are deduplicated, bounded, and contribute partial evidence when coverage is incomplete", () => {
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
  const base = {
    worktreeId: localWorktree.worktreeId,
    tool: "claude-code" as const,
    branch: item.headBranch,
    folder: "worktree",
    pid: 100,
    observedAt: generatedAt,
    source: "os" as const,
  };
  const first = {
    ...base,
    id: "process-0",
    command: "command-0",
    startedAt: "2026-11-30T11:40:00Z",
  };
  const duplicate = { ...first, id: "process-duplicate", pid: 999 };
  const deduped = projectRepositoryBoardToInflight(
    board([item], {
      localWorktree,
      localWorktrees: [localWorktree],
      localProcesses: [first, duplicate],
    }),
  );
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
  const limited = projectRepositoryBoardToInflight(
    board([item], {
      localWorktree,
      localWorktrees: [localWorktree],
      localProcesses: many,
    }),
  );
  const commands = limited.prs[0]?.local?.agentCommands ?? [];
  assert.equal(commands.length, 10);
  assert.ok(commands.every((command) => command.command.length <= 80));
  const partial = projectRepositoryBoardToInflight(
    board([item], {
      coverage: {
        openPullRequests: "complete",
        historyPullRequests: "complete",
        metadata: "complete",
        reviewThreads: "complete",
        timeline: "complete",
        localWorktrees: "complete",
        localSessions: "unavailable",
        localProcesses: "unavailable",
      },
      localWorktree,
      localWorktrees: [localWorktree],
      localProcesses: [first],
    }),
  );
  assert.equal(partial.prs[0]?.evidenceCoverage?.agents, "partial");
});

await test("a fresh exact-worktree process remains active when it started before PR creation", () => {
  const item = pr({ headRepositoryId: "repo-node", createdAt: "2026-11-30T11:00:00Z" });
  const localWorktree = {
    worktreeId: "local-worktree",
    label: "worktree",
    branch: item.headBranch,
    headSha: item.headSha,
    upstream: { ref: `origin/${item.headBranch}`, sha: item.headSha, ahead: 0 },
    uncommitted: 0,
    observedAt: generatedAt,
  };
  const process = {
    id: "long-running-process",
    worktreeId: localWorktree.worktreeId,
    tool: "claude-code" as const,
    branch: item.headBranch,
    folder: "worktree",
    command: "pnpm test",
    pid: 12345,
    startedAt: "2026-11-30T10:00:00Z",
    observedAt: generatedAt,
    source: "os" as const,
  };
  const projected = projectRepositoryBoardToInflight(
    board([item], {
      localWorktree,
      localWorktrees: [localWorktree],
      localProcesses: [process],
    }),
  );
  assert.deepEqual(projected.prs[0]?.local?.agentCommands, [
    {
      command: "claude-code: pnpm test",
      startedAt: process.startedAt,
    },
  ]);
  const row = buildInflightRows(projected, Date.parse(generatedAt))[0];
  assert.equal(row?.status.kind, "working");
});
