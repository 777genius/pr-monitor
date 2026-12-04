const historySpan = (
  id: string,
  cohort: string,
  start: string,
  end: string,
  outcome: "success" | "failure" = "success",
): InflightSpan => ({
  id,
  historyKey: cohort,
  trainingEligible: true,
  kind: "checks",
  start,
  end,
  outcome,
  label: "CI",
  lanes: [{ id: "job-1", name: "test", start, end, outcome, url: "" }],
});

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  inflightCalibrationEvidence,
  buildInflightFlow,
  inflightSpanKey,
  findInflightSpan,
  estimateInflightEnd,
  type InflightSpan,
  type InflightWorkflowJob,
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
  assert.equal(evidence.checks.factor, 2);
  assert.equal(evidence.checks.sampleCount, 3);
  assert.equal(evidence.checks.confidence, "low-sample");
  assert.equal(evidence.checks.errorBandSeconds, 60);
  assert.equal(evidence.queue.confidence, "uncalibrated");
});

const graphAt = "2026-11-30T12:00:00.000Z";
const graphNow = Date.parse(graphAt) + 120_000;
const lane = (id: string, name: string) => ({
  id,
  name,
  start: graphAt,
  end: null,
  outcome: "running" as const,
  url: "",
});
const definition = (id: string, label: string, needs: string[] = []): InflightWorkflowJob => ({
  id,
  label,
  bases: [label],
  needs,
  gated: false,
  reusable: false,
});
const span = (lanes: InflightSpan["lanes"], workflow?: InflightSpan["workflow"]): InflightSpan => ({
  kind: "checks",
  start: graphAt,
  end: null,
  outcome: "running",
  label: "CI",
  ...(lanes === undefined ? {} : { lanes }),
  ...(workflow === undefined ? {} : { workflow }),
});

await test("run-specific unknown graph cannot inherit a different workflow definition", () => {
  const graph = buildInflightFlow(
    span([lane("1", "build"), lane("2", "test")], null),
    [definition("build", "build"), definition("test", "test", ["build"])],
    {},
    graphNow,
  );
  assert.equal(graph.nodes.length, 2);
  assert.deepEqual(graph.edges, []);
  assert.deepEqual(estimateInflightEnd(graph, graphNow).overrunning, []);
});

await test("ambiguous duplicate labels keep distinct runtime jobs without fabricated edges", () => {
  const graph = buildInflightFlow(
    span([lane("1", "test"), lane("2", "test")]),
    [definition("a", "test"), definition("b", "test", ["a"])],
    {},
    graphNow,
  );
  assert.equal(graph.nodes.length, 2);
  assert.equal(new Set(graph.nodes.map((node) => node.id)).size, 2);
  assert.deepEqual(graph.edges, []);
});

await test("legacy matrix aliases keep run-specific jobs distinct", () => {
  const workflow = [
    definition("prepare", "prepare"),
    definition("matrix", "test", ["prepare"]),
    {
      ...definition("matrix-engines", "test", ["prepare"]),
      bases: ["test", "matrix-engines"],
    },
    definition("finish", "finish", ["matrix-engines"]),
  ];
  const lanes = [
    lane("1", "prepare"),
    lane("render", "test (render)"),
    lane("integration", "test (integration)"),
    lane("unit-a", "test (unit-a)"),
    lane("bridge", "test (bridge)"),
    lane("unit-b", "test (unit-b)"),
    lane("browser", "test (browser)"),
    lane("finish", "finish"),
  ];
  const legacy = buildInflightFlow(span(lanes), workflow, {}, graphNow);
  assert.equal(legacy.nodes.length, 3);
  assert.equal(legacy.nodes.find((node) => node.id === "matrix")?.jobs.length, 6);
  assert.equal(legacy.edges.length, 2);
  assert(legacy.edges.some((edge) => edge.from === "matrix" && edge.to === "finish"));

  const specific = buildInflightFlow(span(lanes, workflow), [], {}, graphNow);
  assert.equal(specific.nodes.filter((node) => node.label.startsWith("test (")).length, 6);
  assert.equal(
    specific.nodes.some((node) => node.id === "matrix"),
    false,
  );
  assert.equal(specific.edges.length, 1);
  assert(specific.edges.some((edge) => edge.from === "prepare" && edge.to === "finish"));
});

await test("cyclic or duplicate-ID graphs fall back to observed jobs", () => {
  for (const workflow of [
    [definition("a", "build", ["b"]), definition("b", "test", ["a"])],
    [definition("a", "build"), definition("a", "test")],
  ]) {
    const graph = buildInflightFlow(
      span([lane("1", "build"), lane("2", "test")], workflow),
      [],
      {},
      graphNow,
    );
    assert.equal(graph.nodes.length, 2);
    assert.deepEqual(graph.edges, []);
    assert.equal(graph.layers, 1);
  }
});

await test("valid run-specific diamond retains dependency edges and matrix grouping", () => {
  const workflow = [
    definition("a", "build"),
    definition("b", "test", ["a"]),
    definition("c", "lint", ["a"]),
    definition("d", "finish", ["b", "c"]),
  ];
  const graph = buildInflightFlow(
    span(
      [
        lane("1", "build"),
        lane("2", "test (linux)"),
        lane("3", "test (windows)"),
        lane("4", "lint"),
        lane("5", "finish"),
      ],
      workflow,
    ),
    [],
    {},
    graphNow,
  );
  assert.equal(graph.nodes.length, 4);
  assert.equal(graph.edges.length, 4);
  assert.equal(graph.nodes.find((node) => node.id === "b")?.jobs.length, 2);
});

await test("run selection stays on the exact attempt when workflows share a start timestamp", () => {
  const a = { ...span([]), id: "workflow:1:run:7:attempt:1" };
  const b = { ...span([]), id: "workflow:2:run:8:attempt:1" };
  const refreshed = { ...b, label: "CI finished", outcome: "success" as const, end: graphAt };
  assert.equal(findInflightSpan([a, refreshed], inflightSpanKey(b)), refreshed);
  assert.equal(findInflightSpan([a], inflightSpanKey(b)), undefined);
  const legacy = span([]);
  assert.equal(findInflightSpan([legacy, { ...legacy }], inflightSpanKey(legacy)), undefined);
});

await test("source-backed job history excludes future runs, the target execution and unrelated workflows", async () => {
  const { comparableJobHistory, historyForSpan } = await import("../../../src/index.js");
  const at = Date.parse("2026-11-30T12:00:00Z");
  const prior = historySpan("old", "cohort-a", "2026-11-30T10:00:00Z", "2026-11-30T10:05:00Z");
  const target = historySpan("target", "cohort-a", "2026-11-30T11:00:00Z", "2026-11-30T11:05:00Z");
  const future = historySpan("future", "cohort-a", "2026-11-30T11:59:00Z", "2026-11-30T12:05:00Z");
  const foreign = historySpan(
    "foreign",
    "cohort-b",
    "2026-11-30T09:00:00Z",
    "2026-11-30T09:10:00Z",
  );
  const failure = historySpan(
    "failed",
    "cohort-a",
    "2026-11-30T09:00:00Z",
    "2026-11-30T09:10:00Z",
    "failure",
  );
  const prs = [
    { spans: [prior, target, future, foreign, failure, prior] },
  ] as unknown as import("../../../src/index.js").InflightPullRequest[];
  const history = comparableJobHistory(prs, at, target.id);
  assert.deepEqual(historyForSpan(target, history)["checks:test"], [300]);
  assert.deepEqual(historyForSpan(foreign, history)["checks:test"], [600]);
  assert.deepEqual(historyForSpan({ ...target, historyKey: null }, history), {});
});
