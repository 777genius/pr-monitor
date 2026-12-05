import assert from "node:assert/strict";
import { test } from "node:test";
import { projectRepositoryBoardToInflight } from "../../../src/index.js";
import { generatedAt, pr, board, sessionActivity } from "./repository-board-fixtures.js";

function localFixture() {
  const item = pr({ headRepositoryId: "repo-node" });
  const worktree = {
    worktreeId: "local-worktree",
    label: "worktree",
    branch: item.headBranch,
    headSha: item.headSha,
    upstream: { ref: "origin/feature", sha: item.headSha, ahead: 0 },
    uncommitted: 0,
    observedAt: generatedAt,
  };
  const session = sessionActivity(item, worktree.worktreeId);
  const event = {
    kind: "gate" as const,
    branch: item.headBranch,
    at: "2026-11-30T10:03:00Z",
    label: "tests",
    ok: true,
    durationMs: 120_000,
  };
  return { item, worktree, session: { ...session, events: [event] }, event };
}

await test("a paired long local command reaches the original local rail with its actual duration and result", () => {
  const f = localFixture();
  for (const ok of [true, false]) {
    const value = projectRepositoryBoardToInflight(
      board([f.item], {
        localWorktrees: [f.worktree],
        localSessions: [{ ...f.session, events: [{ ...f.event, ok }] }],
      }),
    );
    const spans = value.prs[0]!.spans.filter((span) => span.kind === "local");
    assert.equal(spans.length, 1);
    assert.equal(spans[0]!.start, "2026-11-30T10:03:00.000Z");
    assert.equal(spans[0]!.end, "2026-11-30T10:05:00.000Z");
    assert.equal(spans[0]!.outcome, ok ? "success" : "failure");
    assert.equal(spans[0]!.label, "tests");
  }
});

await test("short, unfinished, future-completing and foreign-worktree commands do not fabricate a completed local rail", () => {
  const f = localFixture();
  const events = [
    { ...f.event, durationMs: 60_000 },
    { ...f.event, durationMs: 0 },
    { ...f.event, durationMs: 24 * 60 * 60_000 },
  ];
  for (const event of events) {
    const value = projectRepositoryBoardToInflight(
      board([f.item], {
        localWorktrees: [f.worktree],
        localSessions: [{ ...f.session, events: [event] }],
      }),
    );
    assert.equal(value.prs[0]!.spans.filter((span) => span.kind === "local").length, 0);
  }
  const foreign = projectRepositoryBoardToInflight(
    board([f.item], {
      localWorktrees: [f.worktree],
      localSessions: [{ ...f.session, worktreeId: "other" }],
    }),
  );
  assert.equal(foreign.prs[0]!.spans.filter((span) => span.kind === "local").length, 0);
});

await test("identical observed commands in distinct admitted worktrees keep distinct identities", () => {
  const f = localFixture();
  const other = { ...f.worktree, worktreeId: "second-worktree" };
  const value = projectRepositoryBoardToInflight(
    board([f.item], {
      localWorktrees: [f.worktree, other],
      localSessions: [
        f.session,
        { ...f.session, worktreeId: other.worktreeId, id: "second-session" },
      ],
    }),
  );
  const spans = value.prs[0]!.spans.filter((span) => span.kind === "local");
  assert.equal(spans.length, 2);
  assert.notEqual(spans[0]!.id, spans[1]!.id);
});
