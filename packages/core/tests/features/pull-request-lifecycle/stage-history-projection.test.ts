import assert from "node:assert/strict";
import { test } from "node:test";
import { buildInflightRows, projectRepositoryBoardToInflight } from "../../../src/index.js";
import { board, pr, generatedAt } from "./repository-board-fixtures.js";
import { historyRun, stageHistory, runningChecks } from "./stage-history-fixtures.js";

await test("seven-day stage timing and thirty-hour calibration use real completed jobs independently", () => {
  const runs = [
    historyRun({ id: 1, start: "2026-11-25T09:00:00Z", seconds: 600 }),
    historyRun({ id: 2, start: "2026-11-30T08:00:00Z", seconds: 1200 }),
    historyRun({ id: 3, start: "2026-11-30T09:00:00Z", seconds: 2400 }),
  ];
  const snapshot = projectRepositoryBoardToInflight(
    board([pr({ ci: { runs: [runningChecks()], coverage: "complete" } })], {
      stageHistory: stageHistory(runs),
    }),
  );
  const span = snapshot.prs[0]!.spans[0]!;
  assert.equal(snapshot.windowStart, "2026-11-29T06:00:00.000Z");
  assert.equal(snapshot.stageHistory?.windowStart, "2026-11-23T12:00:00.000Z");
  assert.equal(snapshot.medians.checks, 1200);
  assert.equal(snapshot.p90.checks, 2400);
  assert.equal(span.stageHistory?.sampleCount, 3);
  assert.deepEqual(span.jobHistory?.["checks:Tests"], [1200, 2400]);
  assert.equal(span.calibration?.sampleCount, 6);
  assert.equal(span.calibration.state, "low-sample");
  assert.equal(span.calibration.factor, 4);
  assert.equal(snapshot.etaFactor.checks, 4);
  assert.ok((span.calibration.errorBandSeconds ?? 0) > 0);
  const row = buildInflightRows(snapshot, Date.parse(generatedAt))[0]!;
  assert.equal(row.forecast.segments[0]?.end, Date.parse(generatedAt) + 2280 * 4 * 1000);
  assert.equal(row.forecast.landsAt, null);
  assert.deepEqual(snapshot.accuracy, { checks: null, live: null });
});

await test("stage training rejects failed, rerun, incomplete, future and mismatched source evidence", () => {
  const valid = historyRun({ id: 1 });
  const invalid = [
    historyRun({ id: 2, overrides: { conclusion: "failure" } }),
    historyRun({ id: 3, overrides: { attempt: 2 } }),
    historyRun({ id: 4, overrides: { jobsCoverage: "partial" } }),
    historyRun({ id: 5, start: "2026-11-30T12:01:00Z" }),
    historyRun({ id: 6, overrides: { repositoryId: "other" } }),
    historyRun({ id: 7, start: "2026-11-22T12:01:00Z" }),
    historyRun({ id: 8, overrides: { jobs: [{ ...valid.jobs[0]!, conclusion: "skipped" }] } }),
    historyRun({ id: 9, overrides: { jobs: [{ ...valid.jobs[0]!, completedAt: null }] } }),
    historyRun({ id: 10, overrides: { jobs: [{ ...valid.jobs[0]!, conclusion: "unknown" }] } }),
  ];
  const snapshot = projectRepositoryBoardToInflight(
    board([], { stageHistory: stageHistory([valid, ...invalid, valid]) }),
  );
  assert.equal(snapshot.medians.checks, 600);
  assert.equal(snapshot.p90.checks, 600);
  assert.equal(snapshot.stageHistory?.cohorts[0]?.sampleCount, 1);
});

await test("source forecasts use only their exact immutable definition and event cohort", () => {
  const target = runningChecks();
  const matching = historyRun({ id: 1, seconds: 600 });
  const otherWorkflow = historyRun({ id: 2, seconds: 10, overrides: { workflowId: 2 } });
  const changed = historyRun({
    id: 3,
    seconds: 20,
    overrides: { definition: { ...target.definition!, blobSha: "c".repeat(40) } },
  });
  const queue = historyRun({ id: 4, seconds: 30, overrides: { event: "merge_group" } });
  const unknown = { ...historyRun({ id: 5, seconds: 40 }) };
  delete unknown.definition;
  const snapshot = projectRepositoryBoardToInflight(
    board([pr({ ci: { runs: [target], coverage: "complete" } })], {
      stageHistory: stageHistory([matching, otherWorkflow, changed, queue, unknown]),
    }),
  );
  const span = snapshot.prs[0]!.spans[0]!;
  assert.equal(snapshot.medians.checks, 0);
  assert.equal(span.stageHistory?.medianSeconds, 600);
  assert.deepEqual(span.jobHistory?.["checks:Tests"], [600]);
  assert.equal(span.calibration?.sampleCount, 2);
  assert.equal(snapshot.medians.queue, 30);
  const withoutDefinition = { ...target };
  delete withoutDefinition.definition;
  const unavailable = projectRepositoryBoardToInflight(
    board([pr({ ci: { runs: [withoutDefinition], coverage: "complete" } })], {
      stageHistory: stageHistory([matching]),
    }),
  );
  const unknownSpan = unavailable.prs[0]!.spans[0]!;
  assert.equal(unknownSpan.stageHistory, undefined);
  assert.deepEqual(unknownSpan.jobHistory, {});
  assert.equal(unknownSpan.calibration?.factor, 1);
  assert.equal(unknownSpan.calibration.errorBandSeconds, null);
  assert.equal(buildInflightRows(unavailable, Date.parse(generatedAt))[0]?.forecast.overdueBy, 0);
});

await test("missing and stale history retain unknown evidence and the original estimate fallback", () => {
  const input = board([pr({ ci: { runs: [runningChecks()], coverage: "complete" } })]);
  const snapshot = projectRepositoryBoardToInflight(input);
  assert.equal(snapshot.stageHistory?.coverage, "unavailable");
  const span = snapshot.prs[0]!.spans[0]!;
  assert.equal(span.calibration?.state, "uncalibrated");
  assert.equal(span.calibration.sampleCount, 0);
  assert.equal(span.calibration.factor, 1);
  assert.equal(span.calibration.errorBandSeconds, null);
  assert.equal(
    buildInflightRows(snapshot, Date.parse(generatedAt))[0]?.forecast.segments[0]?.end,
    Date.parse(generatedAt) + 60_000,
  );
  const old = stageHistory([historyRun({ id: 1 })], {
    windowStart: "2026-11-23T11:00:00.000Z",
    windowEnd: "2026-11-30T11:00:00.000Z",
    observedAt: "2026-11-30T11:00:00.000Z",
  });
  const stale = projectRepositoryBoardToInflight({ ...input, stageHistory: old });
  assert.equal(stale.stageHistory?.stale, true);
  assert.equal(stale.medians.checks, 0);
  assert.equal(stale.prs[0]?.spans[0]?.stageHistory, undefined);
});

await test("a PR-head file without its exact execution binding cannot establish DAG or comparable history", () => {
  const target = runningChecks();
  const missing = { ...target.definition! };
  delete missing.runBinding;
  const stale = {
    ...target.definition!,
    runBinding: { ...target.definition!.runBinding!, attempt: 2 },
  };
  for (const definition of [missing, stale]) {
    assert.equal(definition.commitSha, target.headSha);
    const snapshot = projectRepositoryBoardToInflight(
      board([pr({ ci: { runs: [{ ...target, definition }], coverage: "complete" } })], {
        stageHistory: stageHistory([historyRun({ id: 1 })]),
      }),
    );
    const span = snapshot.prs[0]!.spans[0]!;
    assert.equal(span.workflow, null);
    assert.equal(span.historyKey, null);
    assert.deepEqual(span.jobHistory, {});
    assert.equal(span.calibration?.state, "uncalibrated");
  }
  const historical = historyRun({ id: 1 });
  const unbound = { ...historical.definition! };
  delete unbound.runBinding;
  const snapshot = projectRepositoryBoardToInflight(
    board([pr({ ci: { runs: [target], coverage: "complete" } })], {
      stageHistory: stageHistory([{ ...historical, definition: unbound }]),
    }),
  );
  const span = snapshot.prs[0]!.spans[0]!;
  assert.ok(span.workflow);
  assert.deepEqual(span.jobHistory, {});
  assert.equal(span.calibration?.state, "uncalibrated");
});
