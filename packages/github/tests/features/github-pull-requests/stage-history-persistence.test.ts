import assert from "node:assert/strict";
import { test } from "node:test";
import { projectRepositoryBoardToInflight } from "@pr-monitor/core";
import { parseGitHubHistoryCheckpoint, type GitHubHistoryCheckpoint } from "../../../src/index.js";
import { historyReader, historyRun } from "./stage-history-fixture.js";
import { memoryHistory } from "./history-persistence-fixture.js";
import { ok } from "./board-fixture.js";

const path = ".github/workflows/ci.yml";
const source = "jobs:\n  test:\n    name: Tests\n    runs-on: ubuntu-latest\n";

function persistedStages() {
  const memory = memoryHistory();
  const state = { offline: false };
  const reader = historyReader(
    [historyRun(1, { event: "merge_group", path })],
    (request) => {
      if (state.offline && request.path.includes("/actions/")) {
        return { status: 503, headers: {}, body: {} };
      }
      if (request.path.includes("/contents/")) {
        return ok({
          type: "file",
          path,
          sha: "c".repeat(40),
          encoding: "base64",
          size: Buffer.byteLength(source),
          content: Buffer.from(source).toString("base64"),
        });
      }
      return;
    },
    { history: memory.store },
  );
  return { memory, state, reader };
}

function rejectChangedDefinition(checkpoint: GitHubHistoryCheckpoint, at: string): void {
  const stage = checkpoint.stageHistory;
  assert.ok(stage);
  const run = stage.runs[0];
  assert.ok(run?.definition);
  assert.equal(
    parseGitHubHistoryCheckpoint(
      {
        ...checkpoint,
        stageHistory: {
          ...stage,
          runs: [{ ...run, definition: { ...run.definition, commitSha: "d".repeat(40) } }],
        },
      },
      checkpoint,
      at,
    ),
    null,
  );
  // The live adapter never uses a PR-only execution binding for push/merge-group definitions.
  const runBinding = {
    runId: run.id,
    runNodeId: "retained-run-node",
    workflowId: run.workflowId,
    attempt: run.attempt,
    repositoryId: run.repositoryId,
    headSha: run.headSha,
    event: run.event,
  };
  assert.equal(
    parseGitHubHistoryCheckpoint(
      {
        ...checkpoint,
        stageHistory: {
          ...stage,
          runs: [
            {
              ...run,
              nodeId: runBinding.runNodeId,
              definition: { ...run.definition, commitSha: "d".repeat(40), runBinding },
            },
          ],
        },
      },
      checkpoint,
      at,
    ),
    null,
  );
}

await test("second-reader stage history retains original cohorts stale, then revalidates calibration without duplicate executions", async () => {
  const { memory, state, reader } = persistedStages();
  const first = await reader.read();
  assert.ok(first.ok);
  const firstHistory = first.value.stageHistory;
  assert.ok(firstHistory);
  const original = projectRepositoryBoardToInflight(first.value);
  assert.equal(original.stageHistory?.cohorts[0]?.definitionVerified, true);
  assert.equal(original.medians.queue, 600);
  assert.equal(memory.value?.stageHistory?.runs[0]?.definition?.blobSha, "c".repeat(40));
  assert.ok(!JSON.stringify(memory.value).includes("runs-on"));
  state.offline = true;
  reader.clock.now = "2026-11-30T12:10:00.000Z";
  reader.restart();
  const result = await reader.read();
  assert.ok(result.ok);
  assert.equal(result.value.stageHistory?.stale, true);
  assert.equal(result.value.stageHistory.coverage, "partial");
  assert.equal(result.value.stageHistory.observedAt, firstHistory.observedAt);
  assert.equal(result.value.stageHistory.windowEnd, firstHistory.windowEnd);
  assert.equal(
    result.value.stageHistory.runs[0]?.jobs[0]?.completedAt,
    firstHistory.runs[0]?.jobs[0]?.completedAt,
  );
  const restored = projectRepositoryBoardToInflight(result.value);
  assert.deepEqual(restored.stageHistory?.cohorts, original.stageHistory.cohorts);
  assert.equal(restored.stageHistory.stale, true);
  assert.equal(
    restored.medians.queue,
    0,
    "Stale history must not claim a current calibrated median",
  );
  reader.clock.now = "2026-11-30T12:20:00.000Z";
  reader.restart();
  const repeated = await reader.read();
  assert.ok(repeated.ok);
  assert.equal(repeated.value.stageHistory?.observedAt, firstHistory.observedAt);
  assert.equal(repeated.value.stageHistory.windowEnd, firstHistory.windowEnd);
  assert.equal(repeated.value.stageHistory.stale, true);
  state.offline = false;
  const fresh = await reader.read();
  assert.ok(fresh.ok);
  const projected = projectRepositoryBoardToInflight(fresh.value);
  assert.equal(fresh.value.stageHistory?.runs.length, 1);
  assert.equal(fresh.value.stageHistory.stale, undefined);
  assert.equal(projected.stageHistory?.stale, false);
  assert.equal(projected.medians.queue, 600);
  assert.deepEqual(
    projected.stageHistory.cohorts[0]?.executionIds,
    original.stageHistory.cohorts[0].executionIds,
  );
  rejectChangedDefinition(memory.value, reader.clock.now);
});

await test("expired observation cadence keeps bounded old stage facts stale during an outage", async () => {
  const memory = memoryHistory();
  let offline = false;
  const reader = historyReader(
    [historyRun(1)],
    () => (offline ? { status: 503, headers: {}, body: {} } : undefined),
    { history: memory.store },
  );
  const first = await reader.read();
  assert.ok(first.ok);
  offline = true;
  reader.clock.now = "2026-12-01T12:00:00.000Z";
  reader.restart();
  const restored = await reader.read();
  assert.ok(restored.ok);
  assert.equal(restored.value.stageHistory?.stale, true);
  assert.equal(restored.value.stageHistory.runs[0]?.id, 1);
  assert.equal(restored.value.stageHistory.observedAt, first.value.stageHistory?.observedAt);
  assert.equal(restored.value.stageHistory.coverage, "partial");
});

await test("a full restored cohort cannot become fresh from inventory or failed jobs, and corrected timings replace it", async () => {
  const memory = memoryHistory();
  let mode: "initial" | "failed" | "corrected" = "initial";
  const reader = historyReader(
    Array.from({ length: 100 }, (_, index) => historyRun(index + 1)),
    (request) => {
      if (!request.path.includes("/jobs?")) {
        return;
      }
      if (mode === "failed") {
        return { status: 503, headers: {}, body: {} };
      }
      if (mode === "corrected") {
        const id = Number(/\/runs\/(\d+)/.exec(request.path)?.[1]);
        return ok({
          total_count: 1,
          jobs: [
            {
              id: id * 10,
              name: "Corrected tests",
              status: "completed",
              conclusion: "success",
              created_at: "2026-11-29T08:01:00Z",
              started_at: "2026-11-29T08:01:00Z",
              completed_at: "2026-11-29T08:21:00Z",
            },
          ],
        });
      }
      return;
    },
    { history: memory.store },
  );
  for (let slice = 0; slice < 40 && (memory.value?.stageHistory?.runs.length ?? 0) < 100; slice++) {
    assert.ok((await reader.read()).ok);
  }
  const saved = memory.value?.stageHistory;
  assert.equal(saved?.runs.length, 100);
  reader.restart();
  reader.clock.now = "2026-11-30T12:10:00.000Z";
  mode = "failed";
  const calls = reader.calls.length;
  const failed = await reader.read();
  assert.ok(failed.ok);
  const retained = failed.value.stageHistory;
  assert.ok(retained);
  assert.equal(retained.stale, true);
  assert.equal(retained.runs.length, 100);
  assert.equal(retained.observedAt, saved.observedAt);
  assert.equal(retained.windowEnd, saved.windowEnd);
  assert.ok(reader.calls.slice(calls).some((request) => request.path.includes("/jobs?")));
  mode = "corrected";
  const fresh = await reader.read();
  assert.ok(fresh.ok);
  const corrected = fresh.value.stageHistory;
  assert.ok(corrected);
  assert.equal(corrected.stale, undefined);
  assert.equal(corrected.coverage, "partial");
  assert.ok(corrected.runs.length > 0 && corrected.runs.length < 100);
  assert.ok(corrected.runs.every((run) => run.jobs.every((job) => job.name === "Corrected tests")));
});
