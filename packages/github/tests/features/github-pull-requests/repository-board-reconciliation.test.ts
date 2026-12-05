import assert from "node:assert/strict";
import { test } from "node:test";
import {
  newHead,
  oldHead,
  providerRun,
  reconciledRequests,
  reconciliationScenario,
} from "./board-ci-reconciliation-fixture.js";
import { headRepo, targetRepo } from "./board-fixture.js";

await test("a known running old-head attempt is reconciled after a push and exposed only as actual cancelled history", async () => {
  const f = reconciliationScenario();
  const first = await f.board();
  assert.equal(first.item.ci?.runs[0]?.status, "in_progress");
  assert.equal(first.item.ci.history, undefined);
  assert.equal(reconciledRequests(f).length, 0);
  f.push();
  f.completeOld();
  f.state.runs.set(77, { ...providerRun(77), status: "completed", conclusion: "success" });
  const next = await f.board();
  assert.equal(reconciledRequests(f).length, 1);
  assert.equal(next.item.ci?.historyCoverage, "partial");
  assert.equal(next.item.ci.history?.length, 1);
  assert.deepEqual(
    next.item.ci.runs.map((run) => [run.id, run.headSha]),
    [[99, newHead]],
  );
  const old = next.view.spans.filter((span) => span.current === false);
  assert.equal(old.length, 1);
  assert.equal(old[0]?.outcome, "cancelled");
  assert.equal(old[0].end, "2026-11-30T12:00:45.000Z");
  assert.equal(old[0].id?.includes(oldHead), true);
  assert.ok(next.view.spans.some((span) => span.current === true && span.outcome === "running"));
  assert.ok(!next.view.needsYou.includes("ready-to-merge"));
  assert.ok(!f.api.calls.some((call) => call.path.includes("/runs/77/")));
  await f.board();
  assert.equal(reconciledRequests(f).length, 1);
});

await test("old executions that remain running are never inferred cancelled and can resolve on a later poll", async () => {
  const f = reconciliationScenario();
  await f.board();
  f.push();
  const running = await f.board();
  assert.equal(running.item.ci?.history, undefined);
  assert.ok(!running.view.spans.some((span) => span.current === false));
  f.completeOld();
  assert.equal((await f.board()).item.ci?.history?.length, 1);
  assert.equal(reconciledRequests(f).length, 2);
});

await test("reconciliation rejects changed repository, head repository, workflow, run, attempt, head or event identity", async () => {
  for (const patch of [
    { repository: { ...targetRepo, node_id: "foreign" } },
    { head_repository: { ...headRepo, id: 999 } },
    { id: 90 },
    { workflow_id: 999 },
    { run_attempt: 2 },
    { head_sha: "e".repeat(40) },
    { event: "push" },
    { head_branch: "other" },
  ]) {
    const f = reconciliationScenario();
    await f.board();
    f.push();
    f.completeOld();
    f.state.detailPatch = patch;
    const result = await f.board();
    assert.equal(result.item.ci?.history, undefined);
    assert.ok(result.board.issues.some((issue) => issue.code === "invalid_response"));
    assert.ok(!result.view.spans.some((span) => span.current === false));
  }
});

await test("partial jobs, wrong job identity and missing old runs remain unknown and retryable", async () => {
  for (const failure of ["partial", "identity", "missing"] as const) {
    const f = reconciliationScenario();
    await f.board();
    f.push();
    f.completeOld();
    f.state.partialJobs = failure === "partial";
    f.state.wrongJobIdentity = failure === "identity";
    f.state.detailStatus = failure === "missing" ? 404 : 200;
    assert.equal((await f.board()).item.ci?.history, undefined);
    assert.ok(
      !f.api.calls.some((call) => call.path.includes("/runs/40/") && call.path.includes("page=2")),
    );
    f.state.partialJobs = false;
    f.state.wrongJobIdentity = false;
    f.state.detailStatus = 200;
    assert.equal((await f.board()).item.ci?.history?.length, 1);
  }
});

await test("two known executions per visited PR are reconciled and remaining work continues on the next poll", async () => {
  const f = reconciliationScenario(3);
  await f.board();
  f.push();
  f.completeOld();
  const first = await f.board();
  assert.equal(first.item.ci?.history?.length, 2);
  assert.deepEqual(
    reconciledRequests(f).map((call) => /runs\/(\d+)/.exec(call.path)?.[1]),
    ["40", "41"],
  );
  const second = await f.board();
  assert.equal(second.item.ci?.history?.length, 3);
  assert.deepEqual(
    reconciledRequests(f).map((call) => /runs\/(\d+)/.exec(call.path)?.[1]),
    ["40", "41", "42"],
  );
});

await test("a head change during old-attempt reconciliation withholds the new CI and completion until final verification succeeds", async () => {
  const f = reconciliationScenario();
  await f.board();
  f.push();
  f.completeOld();
  f.state.changeHeadDuringOldRead = "c".repeat(40);
  const changed = await f.board();
  assert.equal(changed.item.ci, undefined);
  assert.ok(changed.board.issues.some((issue) => issue.code === "head_changed"));
  f.state.changeHeadDuringOldRead = null;
  assert.equal((await f.board()).item.ci?.history?.length, 1);
});

await test("lost workflow access during reconciliation stops the board without publishing cached private history", async () => {
  const f = reconciliationScenario();
  await f.board();
  f.push();
  f.completeOld();
  f.state.detailStatus = 403;
  const result = await f.read();
  assert.ok(!result.ok);
  assert.equal(result.error.kind, "forbidden");
});
