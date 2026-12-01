import assert from "node:assert/strict";
import { test } from "node:test";
import { isGitHubReadPath } from "../../../src/index.js";
import { historyRun, historyReader } from "./stage-history-fixture.js";
import { ok, now, targetRepo } from "./board-fixture.js";

await test("repository history continues within the reserved slice, then caches the seven-day result for one hour", async () => {
  const source = historyReader(Array.from({ length: 7 }, (_, i) => historyRun(i + 1)));
  let count = 0;
  let result = await source.read();
  for (let slice = 0; slice < 3; slice++) {
    assert.ok(result.ok);
    assert.ok(source.calls.length - count <= 8);
    count = source.calls.length;
    const history = result.value.stageHistory!;
    assert.equal(history.windowStart, "2026-11-23T12:00:00.000Z");
    assert.equal(history.windowEnd, now);
    assert.equal(result.value.windowStart, "2026-11-29T00:00:00.000Z");
    assert.equal(history.coverage, slice < 2 ? "partial" : "complete");
    if (slice < 2) {
      result = await source.read();
    }
  }
  assert.ok(result.ok);
  assert.equal(result.value.stageHistory?.runs.length, 7);
  assert.equal(source.calls.filter((call) => call.path.includes("status=success")).length, 1);
  assert.equal(source.calls.filter((call) => call.path.endsWith("/attempts/1")).length, 7);
  source.clock.now = "2026-11-30T12:59:59.000Z";
  assert.ok((await source.read()).ok);
  assert.equal(source.calls.length, count);
  source.clock.now = "2026-11-30T13:00:00.000Z";
  const refreshed = await source.read();
  assert.ok(refreshed.ok);
  assert.equal(refreshed.value.stageHistory?.windowEnd, source.clock.now);
  assert.equal(source.calls.filter((call) => call.path.includes("status=success")).length, 2);
});

await test("slow history admits only first successful attempts with complete valid job timing", async () => {
  const source = historyReader([
    historyRun(1),
    historyRun(2, { run_attempt: 2 }),
    historyRun(3, { conclusion: "cancelled" }),
    historyRun(4, { repository: { id: 9, node_id: "foreign" } }),
    historyRun(5, { created_at: "2026-11-20T00:00:00Z" }),
  ]);
  const result = await source.read();
  assert.ok(result.ok);
  assert.deepEqual(
    result.value.stageHistory?.runs.map((run) => run.id),
    [1],
  );
  assert.equal(result.value.stageHistory.coverage, "complete");
  assert.equal(result.value.stageHistory.runs[0]?.jobs[0]?.completedAt, "2026-11-29T08:11:00Z");
  assert.equal(result.value.stageHistory.runs[0].definition, undefined);
  const incomplete = historyReader([historyRun(1)], (request) =>
    request.path.includes("/jobs?") ? ok({ total_count: 2, jobs: [] }) : undefined,
  );
  const missing = await incomplete.read();
  assert.ok(missing.ok);
  assert.equal(missing.value.stageHistory?.runs.length, 0);
  assert.equal(missing.value.stageHistory.coverage, "unavailable");
  const changed = historyReader([historyRun(1)], (request) =>
    request.path.endsWith("/attempts/1")
      ? ok(historyRun(1, { head_sha: "b".repeat(40) }))
      : undefined,
  );
  const mismatched = await changed.read();
  assert.ok(mismatched.ok);
  assert.equal(mismatched.value.stageHistory?.runs.length, 0);
  assert.equal(mismatched.value.stageHistory.coverage, "unavailable");
});

await test("history pagination never claims completeness for an unfulfilled provider count", async () => {
  const source = historyReader([historyRun(1)], (request) =>
    request.path.includes("status=success")
      ? ok({ total_count: 500, workflow_runs: [historyRun(1)] })
      : undefined,
  );
  const result = await source.read();
  assert.ok(result.ok);
  assert.equal(result.value.stageHistory?.coverage, "partial");
});

await test("history authorization failures fail the board read closed and discard prior cache", async () => {
  let failed = false;
  const source = historyReader(
    Array.from({ length: 4 }, (_, i) => historyRun(i + 1)),
    () => (failed ? { status: 401, headers: {}, body: {} } : undefined),
  );
  assert.ok((await source.read()).ok);
  failed = true;
  const denied = await source.read();
  assert.equal(denied.ok, false);
  assert.equal(denied.error.kind, "unauthorized");
  failed = false;
  assert.ok((await source.read()).ok);
  assert.equal(source.calls.filter((call) => call.path.includes("status=success")).length, 2);
});

await test("history request allowlist bounds dates, page count and query shape", () => {
  const path =
    "/repos/example/project/actions/runs?status=success&created=2026-11-23..2026-11-30&per_page=100&page=1";
  assert.equal(isGitHubReadPath(path), true);
  for (const invalid of [
    path.replace("page=1", "page=5"),
    path.replace("2026-11-23", "2026-10-01"),
    path.replace("2026-11-30", "2026-11-31"),
    path.replace("success", "failure"),
    path + "&head_sha=" + "a".repeat(40),
    path.replace("..", "%2E%2E"),
  ]) {
    assert.equal(isGitHubReadPath(invalid), false);
  }
});

await test("default-branch history requires a project workflow policy and never counts fork pushes", async () => {
  const runs = [
    historyRun(1, { event: "push", head_branch: "main", head_repository: targetRepo }),
    historyRun(2, {
      event: "push",
      head_branch: "main",
      head_repository: { id: 22, node_id: "fork" },
    }),
    historyRun(3, { event: "push", head_branch: "feature" }),
    historyRun(4, { event: "merge_group" }),
  ];
  const source = historyReader(runs);
  const without = await source.read();
  assert.ok(without.ok);
  assert.deepEqual(
    without.value.stageHistory?.runs.map((run) => run.id),
    [4],
  );
  const configured = await source.read({ deployment: { workflowId: 8, jobNames: ["Production"] } });
  assert.ok(configured.ok);
  assert.deepEqual(
    configured.value.stageHistory?.runs.map((run) => run.id),
    [1, 4],
  );
});
