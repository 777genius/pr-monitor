import assert from "node:assert/strict";
import { test } from "node:test";
import {
  inflightCalibrationEvidence,
  inflightRemainingFor,
  inflightTypicalOf,
  type InflightCalibrationSample,
} from "../../../src/features/pull-request-lifecycle/application/inflight/index.js";

await test("Inflight retains the original running-job remaining-time fallback", () => {
  assert.equal(inflightRemainingFor([], 0), 60_000);
  assert.equal(inflightRemainingFor([], 240_000), 60_000);
  assert.equal(inflightRemainingFor([], 600_000), 150_000);
  assert.equal(inflightRemainingFor([100, 200, 300], 50_000), 150_000);
});

await test("Inflight uses the original 70th-percentile typical duration", () => {
  assert.equal(inflightTypicalOf([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), 8);
  assert.equal(inflightTypicalOf([]), null);
});

await test("empty calibration is explicitly uncalibrated, not zero-error", () => {
  const evidence = inflightCalibrationEvidence([]);
  assert.deepEqual(evidence.checks, {
    factor: 1,
    sampleCount: 0,
    errorBandSeconds: null,
    confidence: "uncalibrated",
  });
  assert.deepEqual(evidence.queue, {
    factor: 1,
    sampleCount: 0,
    errorBandSeconds: null,
    confidence: "uncalibrated",
  });
});

await test("calibration confidence is metadata and never suppresses the upstream fallback", () => {
  const samples: InflightCalibrationSample[] = [
    { kind: "checks", cut: 0.25, at: 0, estimated: 120_000, actual: 180_000 },
    { kind: "checks", cut: 0.5, at: 1_000_000, estimated: 1_120_000, actual: 1_240_000 },
    { kind: "checks", cut: 0.75, at: 2_000_000, estimated: 2_120_000, actual: 2_300_000 },
  ];
  const evidence = inflightCalibrationEvidence(samples);
  assert.equal(evidence.checks.factor, 1.5);
  assert.equal(evidence.checks.sampleCount, 3);
  assert.equal(evidence.checks.confidence, "low-sample");
  assert.equal(evidence.checks.errorBandSeconds, 60);
  assert.equal(evidence.queue.confidence, "uncalibrated");
});
