import assert from "node:assert/strict";
import { test } from "node:test";
import type { InflightSnapshot, InflightSpan } from "@pr-monitor/core";
import {
  forecastCalibration,
  spanStatistics,
} from "../../../src/features/inflight/lib/span-statistics.js";

const at = "2026-11-30T12:00:00.000Z";
const base: InflightSpan = {
  kind: "checks",
  start: "2026-11-30T11:58:00.000Z",
  end: null,
  outcome: "running",
  label: "Tests",
  lanes: [],
};

function snapshot(span: InflightSpan): InflightSnapshot {
  return {
    generatedAt: at,
    windowStart: "2026-11-29T06:00:00.000Z",
    repo: "example/repo",
    prs: [
      {
        number: 1,
        title: "Change",
        url: "https://github.com/example/repo/pull/1",
        branch: "feature",
        base: "main",
        state: "open",
        isDraft: false,
        createdAt: "2026-11-29T12:00:00Z",
        mergedAt: null,
        additions: 1,
        deletions: 0,
        changedFiles: 1,
        stackParent: null,
        stackChildren: [],
        mergeState: "UNKNOWN",
        unresolvedThreads: 0,
        queue: null,
        spans: [span],
        markers: [],
        sessionIds: [],
        needsYou: [],
        local: null,
        shippedBy: null,
      },
    ],
    sessions: [],
    medians: { checks: 900, queue: 0, verify: 0, deploy: 0 },
    p90: { checks: 1800, queue: 0, verify: 0, deploy: 0 },
    workflow: [],
    jobDurations: {},
    etaFactor: { checks: 9, queue: 1 },
    etaBand: { checks: 540, queue: 0 },
    sources: { githubAt: at, localAt: "", githubError: null },
    accuracy: { checks: null, live: null },
    registry: { builds: {}, live: [], readAt: at },
  };
}

await test("source presentation never borrows stage or replay evidence from snapshot globals", () => {
  const span: InflightSpan = {
    ...base,
    id: "run",
    historyKey: null,
    workflow: null,
    calibration: {
      cohortKey: null,
      factor: 1,
      sampleCount: 0,
      errorBandSeconds: null,
      state: "uncalibrated",
      observedAt: at,
    },
  };
  const snap = snapshot(span);
  assert.deepEqual(spanStatistics(span, snap), { median: 0, p90: 0 });
  const evidence = forecastCalibration(span, snap, "checks");
  assert.equal(evidence.state, "uncalibrated estimate");
  assert.match(evidence.facts[0]![1], /No comparable replay samples/);
  assert.equal(evidence.facts.length, 1);
  assert.doesNotMatch(JSON.stringify(evidence), /within 9m|within 0s/);
});

await test("source presentation retains exact cohort statistics, sample count and measured zero error", () => {
  const span: InflightSpan = {
    ...base,
    id: "run",
    historyKey: "cohort",
    workflow: [],
    stageHistory: {
      key: JSON.stringify(["cohort", "checks"]),
      stage: "checks",
      definitionVerified: true,
      sampleCount: 3,
      medianSeconds: 300,
      p90Seconds: 600,
      executionIds: ["old1", "old2", "old3"],
    },
    calibration: {
      cohortKey: "cohort",
      factor: 1.5,
      sampleCount: 3,
      errorBandSeconds: 120,
      state: "low-sample",
      observedAt: at,
    },
  };
  const snap = snapshot(span);
  assert.deepEqual(spanStatistics(span, snap), { median: 300, p90: 600 });
  const evidence = forecastCalibration(span, snap, "checks");
  assert.equal(evidence.state, "estimate · limited history");
  assert.match(evidence.facts[0]![1], /1\.50× remaining time from 3 replay samples/);
  assert.match(evidence.facts[1]![1], /within 2m/);
  assert.doesNotMatch(JSON.stringify(evidence), /within 9m/);
  const perfect = forecastCalibration(
    { ...span, calibration: { ...span.calibration!, errorBandSeconds: 0, state: "calibrated" } },
    snap,
    "checks",
  );
  assert.equal(perfect.state, "calibrated estimate");
  assert.match(perfect.facts[1]![1], /within 0s/);
  const foreign = { ...span, historyKey: "another-definition" };
  assert.deepEqual(spanStatistics(foreign, snap), { median: 0, p90: 0 });
  assert.equal(forecastCalibration(foreign, snap, "checks").state, "uncalibrated estimate");
});

await test("legacy presentation keeps the original global timing and replay wording", () => {
  const snap = snapshot(base);
  assert.deepEqual(spanStatistics(base, snap), { median: 900, p90: 1800 });
  const evidence = forecastCalibration(base, snap, "checks");
  assert.equal(evidence.state, "estimate");
  assert.deepEqual(evidence.facts, [
    ["In replays", "9 in 10 past runs at this point landed within 9m of this kind of estimate"],
  ]);
  assert.equal(
    evidence.hint,
    "Worked out from each job’s typical time in workflow order, after any queue entries ahead.",
  );
});
