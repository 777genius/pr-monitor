import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildInflightRows,
  emptyInflightEstimateLog,
  INFLIGHT_ACCURACY_ALGORITHM,
  parseInflightEstimateLog,
  projectRepositoryBoardToInflight,
  trackInflightAccuracy,
  type InflightAccuracyFrame,
  type InflightDisplayedProjection,
  type InflightEstimate,
  type RepositoryBoardPullRequest,
} from "../../../src/index.js";
import { board, generatedAt, pr, workflowRun } from "./repository-board-fixtures.js";

const initial = Date.parse(generatedAt);
const iso = (offset: number) => new Date(initial + offset).toISOString();
const activeRun = () =>
  workflowRun({
    status: "in_progress",
    conclusion: null,
    createdAt: iso(-60_000),
    startedAt: iso(-60_000),
    updatedAt: iso(0),
    jobs: [
      {
        id: 1,
        name: "Tests",
        status: "in_progress",
        conclusion: null,
        createdAt: iso(-60_000),
        startedAt: iso(-60_000),
        completedAt: null,
        url: null,
      },
    ],
  });
function frame(
  offset = 0,
  overrides: Partial<RepositoryBoardPullRequest> = {},
): InflightAccuracyFrame {
  const effectiveAt = initial + offset;
  return {
    generation: `generation-${offset}`,
    effectiveAt,
    algorithm: INFLIGHT_ACCURACY_ALGORITHM,
    target: null,
    board: board(
      [
        pr({
          ci: { runs: [activeRun()], coverage: "complete", observedAt: iso(offset) },
          ...overrides,
        }),
      ],
      { generatedAt: iso(offset), githubObservedAt: iso(offset) },
    ),
  };
}
const display = (
  value: InflightAccuracyFrame,
  extra: Partial<InflightDisplayedProjection> = {},
): InflightDisplayedProjection => ({
  generation: value.generation,
  effectiveAt: value.effectiveAt,
  algorithm: value.algorithm,
  displayedAt: value.effectiveAt,
  prs: [7],
  ...extra,
});
const recorded = () => {
  const value = frame();
  return trackInflightAccuracy(emptyInflightEstimateLog(), value, initial, display(value));
};
const completed = (actual = 120_000, overrides: Partial<ReturnType<typeof activeRun>> = {}) => ({
  ...activeRun(),
  status: "completed" as const,
  conclusion: "success" as const,
  updatedAt: iso(actual),
  jobs: [
    {
      ...activeRun().jobs[0]!,
      status: "completed" as const,
      conclusion: "success" as const,
      completedAt: iso(actual),
    },
  ],
  ...overrides,
});

await test("accuracy records only witnessed visible rows, with the exact shared forecast and effective clock", () => {
  const value = frame();
  const original = emptyInflightEstimateLog();
  assert.deepEqual(trackInflightAccuracy(original, value, initial).accuracy, {
    live: null,
    checks: null,
  });
  assert.equal(trackInflightAccuracy(original, value, initial).log.open.length, 0);
  const result = trackInflightAccuracy(original, value, initial, display(value));
  const row = buildInflightRows(
    projectRepositoryBoardToInflight(value.board),
    value.effectiveAt,
  )[0]!;
  assert.equal(result.log.open.length, 1);
  const estimate = result.log.open[0];
  assert.ok(estimate !== undefined);
  assert.equal(estimate.predicted, row.forecast.segments[0]?.end);
  assert.equal(estimate.runKey, row.pr.spans.find((span) => span.kind === "checks")?.id);
  assert.equal(estimate.generation, value.generation);
  assert.equal(estimate.effectiveAt, value.effectiveAt);
  assert.equal(original.open.length, 0);
  assert.equal("prs" in estimate, false);
});

await test("hidden, stale, forged, future and obsolete generation witnesses cannot record estimates", () => {
  const value = frame();
  for (const witness of [
    display(value, { prs: [] }),
    display(value, { generation: "old" }),
    display(value, { algorithm: "old" }),
    display(value, { effectiveAt: initial - 1 }),
    display(value, { displayedAt: initial + 1 }),
  ]) {
    assert.equal(
      trackInflightAccuracy(emptyInflightEstimateLog(), value, initial, witness).log.open.length,
      0,
    );
  }
  const stale = { ...value, board: { ...value.board, githubObservedAt: iso(-151_000) } };
  assert.equal(
    trackInflightAccuracy(emptyInflightEstimateLog(), stale, initial, display(stale)).log.open
      .length,
    0,
  );
  const moved = trackInflightAccuracy(recorded().log, frame(30_000), initial + 30_000);
  assert.equal(
    trackInflightAccuracy(moved.log, frame(10_000), initial + 10_000, display(frame(10_000))).log
      .open.length,
    1,
  );
});

await test("two-minute sampling is deduplicated across serialized restart and repeated generations", () => {
  const first = recorded();
  const restored = parseInflightEstimateLog(JSON.parse(JSON.stringify(first.log)), initial);
  assert.ok(restored !== null);
  assert.equal(
    trackInflightAccuracy(restored, frame(), initial, display(frame())).log.open.length,
    1,
  );
  assert.equal(
    trackInflightAccuracy(restored, frame(119_999), initial + 119_999, display(frame(119_999))).log
      .open.length,
    1,
  );
  assert.equal(
    trackInflightAccuracy(restored, frame(120_000), initial + 120_000, display(frame(120_000))).log
      .open.length,
    2,
  );
});

await test("only the same run/attempt scores a green finish, once across refresh and restart", () => {
  const first = recorded();
  const otherAttempt = frame(180_000, {
    ci: { coverage: "complete", runs: [completed(120_000, { attempt: 2 })] },
  });
  assert.equal(
    trackInflightAccuracy(first.log, otherAttempt, initial + 180_000).accuracy.checks,
    null,
  );
  const terminal = frame(180_000, { ci: { coverage: "complete", runs: [completed()] } });
  const result = trackInflightAccuracy(first.log, terminal, initial + 180_000);
  assert.equal(result.log.open.length, 0);
  const checks = result.accuracy.checks;
  assert.ok(checks !== null);
  assert.equal(checks.estimates, 1);
  assert.equal(checks.prs, 1);
  assert.equal(
    checks.medianAbsSec,
    Math.abs(initial + 120_000 - first.log.open[0]!.predicted) / 1000,
  );
  const restored = parseInflightEstimateLog(
    JSON.parse(JSON.stringify(result.log)),
    initial + 180_000,
  )!;
  assert.equal(
    trackInflightAccuracy(restored, terminal, initial + 180_000).accuracy.checks?.estimates,
    1,
  );
  assert.equal(
    trackInflightAccuracy(restored, frame(25 * 60 * 60_000), initial + 25 * 60 * 60_000).accuracy
      .checks,
    null,
  );
});

await test("head changes, close, ejection and red completion void the affected outstanding estimate", () => {
  const first = recorded();
  const red = completed(60_000, {
    conclusion: "failure",
    jobs: [{ ...completed(60_000).jobs[0]!, conclusion: "failure" }],
  });
  for (const change of [
    { headSha: "c".repeat(40) },
    { state: "closed" as const, closedAt: iso(60_000) },
    {
      timeline: [
        {
          id: "eject",
          kind: "ejected" as const,
          createdAt: iso(60_000),
          actor: null,
          commitSha: null,
          ref: null,
          reason: null,
        },
      ],
    },
    { ci: { coverage: "complete" as const, runs: [red] } },
  ]) {
    const result = trackInflightAccuracy(first.log, frame(180_000, change), initial + 180_000);
    assert.equal(result.log.open.length, 0);
    assert.deepEqual(result.accuracy, { live: null, checks: null });
  }
});

await test("live scoring requires the configured target and exact merge commit with a later successful deployment", () => {
  const seed = recorded().log.open[0]!;
  const live: InflightEstimate = {
    ...seed,
    kind: "live",
    key: "live-fixture",
    target: "target-one",
    predicted: initial + 90_000,
  };
  const log = { ...emptyInflightEstimateLog(), open: [live] };
  const deployment = {
    id: 1,
    sha: "b".repeat(40),
    environment: "production",
    createdAt: iso(30_000),
    coverage: "complete" as const,
    statuses: [{ id: 1, state: "success" as const, createdAt: iso(120_000) }],
  };
  const merged = frame(180_000, {
    state: "merged",
    mergedAt: iso(30_000),
    mergeCommitSha: deployment.sha,
    ci: {
      coverage: "complete",
      runs: [],
      deployments: { items: [deployment], coverage: "complete" },
    },
  });
  const value = { ...merged, target: { key: "target-one", environment: "production" } };
  const result = trackInflightAccuracy(log, value, initial + 180_000);
  assert.deepEqual(result.accuracy.live, {
    estimates: 1,
    prs: 1,
    medianAbsSec: 30,
    p90AbsSec: 30,
    biasSec: 30,
  });
  for (const target of [
    { key: "target-two", environment: "production" },
    { key: "target-one", environment: "staging" },
    null,
  ]) {
    assert.equal(
      trackInflightAccuracy(log, { ...value, target }, initial + 180_000).accuracy.live,
      null,
    );
  }
  const wrongHead = { ...deployment, sha: "d".repeat(40) };
  const other = frame(180_000, {
    ...merged.board.pullRequests[0]!,
    ci: {
      coverage: "complete",
      runs: [],
      deployments: { items: [wrongHead], coverage: "complete" },
    },
  });
  assert.equal(
    trackInflightAccuracy(log, { ...other, target: value.target }, initial + 180_000).accuracy.live,
    null,
  );
});

await test("scored live accuracy stays scoped after target switch, removal and serialized restart while checks remain independent", () => {
  const first = recorded();
  const checks = trackInflightAccuracy(
    first.log,
    frame(180_000, { ci: { coverage: "complete", runs: [completed()] } }),
    initial + 180_000,
  );
  assert.ok(checks.accuracy.checks !== null);
  const live: InflightEstimate = {
    ...first.log.open[0]!,
    kind: "live",
    key: "live-target-scope",
    target: "target-one",
    predicted: initial + 90_000,
  };
  const value: InflightAccuracyFrame = {
    ...frame(180_000, {
      state: "merged",
      mergedAt: iso(30_000),
      mergeCommitSha: "b".repeat(40),
      ci: {
        coverage: "complete",
        runs: [],
        deployments: {
          coverage: "complete",
          items: [
            {
              id: 1,
              sha: "b".repeat(40),
              environment: "production",
              createdAt: iso(30_000),
              coverage: "complete",
              statuses: [{ id: 1, state: "success", createdAt: iso(120_000) }],
            },
          ],
        },
      },
    }),
    target: { key: "target-one", environment: "production" },
  };
  const scored = trackInflightAccuracy({ ...checks.log, open: [live] }, value, initial + 180_000);
  assert.equal(scored.accuracy.live?.estimates, 1);
  assert.deepEqual(scored.accuracy.checks, checks.accuracy.checks);
  let restored = parseInflightEstimateLog(
    JSON.parse(JSON.stringify(scored.log)),
    initial + 180_000,
  )!;
  for (const target of [{ key: "target-two", environment: "staging" }, null]) {
    const scoped = trackInflightAccuracy(restored, { ...value, target }, initial + 180_000);
    assert.equal(scoped.accuracy.live, null);
    assert.deepEqual(scoped.accuracy.checks, checks.accuracy.checks);
    restored = parseInflightEstimateLog(JSON.parse(JSON.stringify(scoped.log)), initial + 180_000)!;
    const restarted = trackInflightAccuracy(restored, { ...value, target }, initial + 180_000);
    assert.equal(restarted.accuracy.live, null);
    assert.deepEqual(restarted.accuracy.checks, checks.accuracy.checks);
    assert.equal(restarted.log.scored.length, 2);
  }
  assert.deepEqual(
    trackInflightAccuracy(restored, value, initial + 180_000).accuracy,
    scored.accuracy,
  );
});

await test("ledger restoration bounds and whitelists data, drops expired entries and deduplicates scored/open copies", () => {
  const first = recorded();
  const item = first.log.open[0]!;
  const raw = {
    ...first.log,
    open: [{ ...item, transcript: "MUST NOT RESTORE" }, item],
    token: "MUST NOT RESTORE",
  };
  const parsed = parseInflightEstimateLog(raw, initial)!;
  assert.equal(parsed.open.length, 1);
  assert.doesNotMatch(JSON.stringify(parsed), /MUST NOT RESTORE|transcript|token/);
  for (const invalid of [
    null,
    {},
    { ...raw, version: 2 },
    { ...raw, open: [{ ...item, predicted: Infinity }] },
    { ...raw, open: Array.from({ length: 20_001 }, () => item) },
  ]) {
    assert.equal(parseInflightEstimateLog(invalid, initial), null);
  }
  assert.equal(parseInflightEstimateLog(raw, initial + 24 * 60 * 60_000)?.open.length, 0);
  const scored = { ...item, actual: initial + 30_000 };
  assert.equal(
    parseInflightEstimateLog({ ...raw, scored: [scored, scored] }, initial + 30_000)?.open.length,
    0,
  );
});
