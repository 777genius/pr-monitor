import assert from "node:assert/strict";
import { test } from "node:test";
import {
  elapsedMs,
  formatDuration,
  projectSnapshot,
  type PullRequestSnapshot,
  type WorkflowRun,
} from "../../../src/index.js";

const head = "a".repeat(40);
const now = "2026-11-28T12:10:00Z";
const snapshot: PullRequestSnapshot = {
  pullRequest: {
    repository: { provider: "github", owner: "example", repo: "project" },
    number: 12,
    title: "A useful change",
    author: "contributor",
    url: "https://github.com/example/project/pull/12",
    headSha: head,
    headBranch: "feature",
    baseBranch: "main",
    state: "open",
    draft: false,
    createdAt: "2026-11-28T12:00:00Z",
    updatedAt: "2026-11-28T12:05:00Z",
  },
  checks: [],
  runs: [],
  reviews: [],
  merge: { mergeable: true, state: "clean" },
  coverage: { checks: "complete", workflows: "complete", reviews: "complete", jobs: "complete" },
  fetchedAt: now,
  issues: [],
};
const successfulRun: WorkflowRun = {
  id: 1,
  workflowId: 10,
  name: "CI",
  headSha: head,
  attempt: 2,
  status: "completed",
  conclusion: "success",
  createdAt: "2026-11-28T12:00:00Z",
  startedAt: "2026-11-28T12:03:00Z",
  updatedAt: "2026-11-28T12:05:00Z",
  url: "https://github.com/example/project/actions/runs/1",
  jobs: [],
};

await test("no checks and green CI never imply merge eligibility", () => {
  assert.equal(projectSnapshot(snapshot, now).ci, "unknown");
  const view = projectSnapshot({ ...snapshot, runs: [successfulRun] }, now);
  assert.equal(view.ci, "passed");
  assert.equal(view.review, "pending");
  assert.equal(view.merge, "unknown");
});

await test("newest attempt supersedes its own failure while independent runs remain independent", () => {
  const older = { ...successfulRun, attempt: 1, conclusion: "failure" as const };
  assert.equal(projectSnapshot({ ...snapshot, runs: [older, successfulRun] }, now).ci, "passed");
  assert.equal(projectSnapshot({ ...snapshot, runs: [successfulRun, older] }, now).ci, "passed");
  assert.equal(
    projectSnapshot({ ...snapshot, runs: [successfulRun, { ...older, id: 2 }] }, now).ci,
    "failed",
  );
});

await test("old heads, partial reads and skipped/neutral results cannot produce PASS", () => {
  assert.equal(
    projectSnapshot({ ...snapshot, runs: [{ ...successfulRun, headSha: "b".repeat(40) }] }, now).ci,
    "unknown",
  );
  assert.equal(
    projectSnapshot(
      { ...snapshot, runs: [successfulRun], coverage: { ...snapshot.coverage, checks: "partial" } },
      now,
    ).ci,
    "unknown",
  );
  for (const conclusion of ["skipped", "neutral", "cancelled", "unknown"] as const) {
    assert.equal(
      projectSnapshot({ ...snapshot, runs: [{ ...successfulRun, conclusion }] }, now).ci,
      "attention",
    );
  }
});

await test("queued and running remain active observations; a raced head invalidates the summary", () => {
  assert.equal(
    projectSnapshot(
      { ...snapshot, runs: [{ ...successfulRun, status: "queued", conclusion: null }] },
      now,
    ).ci,
    "queued",
  );
  assert.equal(
    projectSnapshot(
      { ...snapshot, runs: [{ ...successfulRun, status: "in_progress", conclusion: null }] },
      now,
    ).ci,
    "running",
  );
  const raced = projectSnapshot(
    {
      ...snapshot,
      runs: [successfulRun],
      issues: [{ section: "head", code: "head_changed", message: "Changed", retryAt: null }],
    },
    now,
  );
  assert.equal(raced.ci, "unknown");
  assert.equal(raced.review, "unknown");
  assert.equal(raced.stale, true);
});

await test("review decisions preserve reviewer ownership and do not reuse old-head approvals", () => {
  const approval = {
    id: 1,
    author: "reviewer",
    state: "approved" as const,
    commitSha: head,
    submittedAt: "2026-11-28T12:01:00Z",
    url: null,
  };
  assert.equal(projectSnapshot({ ...snapshot, reviews: [approval] }, now).review, "approved");
  assert.equal(
    projectSnapshot({ ...snapshot, reviews: [{ ...approval, commitSha: "b".repeat(40) }] }, now)
      .review,
    "pending",
  );
  const comment = {
    ...approval,
    id: 2,
    state: "commented" as const,
    submittedAt: "2026-11-28T12:02:00Z",
  };
  assert.equal(
    projectSnapshot({ ...snapshot, reviews: [approval, comment] }, now).review,
    "approved",
  );
  assert.equal(
    projectSnapshot({ ...snapshot, reviews: [approval, { ...comment, state: "dismissed" }] }, now)
      .review,
    "pending",
  );
  assert.equal(
    projectSnapshot(
      {
        ...snapshot,
        reviews: [approval, { ...comment, author: "another", state: "changes_requested" }],
      },
      now,
    ).review,
    "changes_requested",
  );
});

await test("missing and reversed timestamps stay unknown; clock skew and old snapshots are stale", () => {
  assert.equal(elapsedMs(null, now), null);
  assert.equal(elapsedMs(now, "2026-11-28T12:00:00Z"), null);
  assert.equal(elapsedMs("invalid", now), null);
  assert.equal(formatDuration(null), "Unknown");
  assert.equal(formatDuration(125000), "2m 5s");
  assert.equal(projectSnapshot(snapshot, "2026-11-28T12:15:00Z").stale, true);
  assert.equal(projectSnapshot(snapshot, "2026-11-28T12:09:00Z").stale, true);
});
