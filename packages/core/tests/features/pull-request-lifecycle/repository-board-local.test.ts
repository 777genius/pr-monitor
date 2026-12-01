import assert from "node:assert/strict";
import { test } from "node:test";
import { projectRepositoryBoardToInflight } from "../../../src/index.js";
import { generatedAt, pr, board } from "./repository-board-fixtures.js";

await test("native worktree observations require exact repository and branch identity and verified tracking SHA", () => {
  const item = pr({ headRepositoryId: "repo-node" });
  const localWorktree = {
    worktreeId: "local-worktree",
    label: "worktree",
    branch: item.headBranch,
    headSha: "b".repeat(40),
    upstream: { ref: "origin/feature", sha: item.headSha, ahead: 2 },
    uncommitted: 3,
    observedAt: generatedAt,
  };
  const value = projectRepositoryBoardToInflight(
    board([item, pr({ number: 8 })], { localWorktree }),
  );
  assert.equal(value.prs[0]?.local?.unpushed, 2);
  assert.equal(value.prs[0].local.uncommitted, 3);
  assert.equal(value.prs[0].local.behindMaster, null);
  assert.equal(value.prs[0].local.mergeChecked, false);
  assert.equal(value.prs[1]?.local, null);
  const stale = projectRepositoryBoardToInflight(
    board([item], {
      localWorktree: {
        ...localWorktree,
        upstream: { ...localWorktree.upstream, sha: "c".repeat(40) },
      },
    }),
  );
  assert.equal(stale.prs[0]?.local?.unpushed, null);
  assert.equal(stale.prs[0].local.trackingVerified, false);
});

await test("local default-branch distance requires the exact provider base SHA and branch", () => {
  const item = pr({ headRepositoryId: "repo-node" });
  const observation = {
    worktreeId: "local-worktree",
    label: "worktree",
    branch: item.headBranch,
    headSha: "a".repeat(40),
    upstream: null,
    uncommitted: 0,
    observedAt: generatedAt,
    defaultBase: { ref: "origin/main", sha: item.baseSha!, behind: 3 },
  };
  const local = projectRepositoryBoardToInflight(board([item], { localWorktree: observation }))
    .prs[0]?.local;
  assert.equal(local?.behindMaster, 3);
  for (const base of [
    { ...observation.defaultBase, sha: "f".repeat(40) },
    { ...observation.defaultBase, ref: "origin/other" },
  ]) {
    assert.equal(
      projectRepositoryBoardToInflight(
        board([item], { localWorktree: { ...observation, defaultBase: base } }),
      ).prs[0]?.local?.behindMaster,
      null,
    );
  }
});

await test("conflict preview is native, bound to both exact commits and the provider base", () => {
  const item = pr({ headRepositoryId: "repo-node" });
  const localWorktree = {
    worktreeId: "local-worktree",
    label: "worktree",
    branch: item.headBranch,
    headSha: "a".repeat(40),
    upstream: null,
    uncommitted: 2,
    observedAt: generatedAt,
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
    const stale = projectRepositoryBoardToInflight(
      board([item], { localWorktree: { ...localWorktree, conflictPreview } }),
    ).prs[0]?.local;
    assert.equal(stale?.mergeChecked, false);
    assert.deepEqual(stale.conflicts, []);
  }
});
