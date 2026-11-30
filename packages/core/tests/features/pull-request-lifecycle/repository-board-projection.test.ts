import assert from "node:assert/strict";
import { test } from "node:test";
import { buildInflightRows, projectRepositoryBoardToInflight } from "../../../src/index.js";
import type { RepositoryBoardPullRequest, RepositoryBoardSnapshot } from "../../../src/index.js";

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
  assert.equal(projected.prs[0]?.evidenceCoverage?.checks, "unavailable");
  assert.equal(projected.prs[0]?.evidenceCoverage?.production, "unavailable");
  assert.deepEqual(projected.sessions, []);
  const row = buildInflightRows(projected, Date.parse(generatedAt))[0];
  assert.equal(row?.forecast.landsAt, null);
  assert.equal(row?.status.fact, "CI evidence unavailable");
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
  assert.equal(value.queue?.etaSeconds, 240);
  assert.equal(value.markers.some((marker) => marker.kind === "enqueued"), true);
  assert.equal(value.reviewThreadsComplete, false);
  assert.equal(value.unresolvedThreads, 1);
  assert.deepEqual(value.needsYou, ["review-threads"]);
  const row = buildInflightRows(projected, Date.parse(generatedAt))[0];
  assert.equal(row?.status.kind, "queued");
  assert.equal(row?.forecast.landsAt, null);
});
await test("merged PR without production evidence is not called nothing-to-deploy", () => {
  const item = pr({
    state: "merged", mergedAt: "2026-11-30T11:00:00.000Z", mergeCommitSha: "c".repeat(40),
    timeline: [{ id: "merged-event", kind: "merged", createdAt: "2026-11-30T11:00:00.000Z", actor: "maintainer", commitSha: "c".repeat(40), ref: null, reason: null }],
  });
  const projected = projectRepositoryBoardToInflight(board([item]));
  const row = buildInflightRows(projected, Date.parse(generatedAt))[0];
  assert.equal(row?.status.kind, "merged");
  assert.equal(row?.status.fact, "production evidence unavailable");
  assert.equal(row?.forecast.landsAt, null);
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
