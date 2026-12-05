import assert from "node:assert/strict";
import { test } from "node:test";
import {
  emptyInflightEstimateLog,
  INFLIGHT_ACCURACY_ALGORITHM,
  trackInflightAccuracy,
  type InflightAccuracyFrame,
  type InflightEstimate,
  type RepositoryBoardShippingRun,
  type WorkflowJob,
} from "../../../src/index.js";
import { generatedAt } from "./repository-board-fixtures.js";
import {
  deployedAt,
  inactiveShipping,
  mergeA,
  replacementSha,
  shipping,
  shippingBoard,
  targetedReplacement,
} from "./shipping-fixture.js";

const at = Date.parse("2026-11-30T09:59:00.000Z");
const now = Date.parse(generatedAt);
const estimate: InflightEstimate = {
  generation: "before-merge",
  effectiveAt: at,
  displayedAt: at,
  algorithm: INFLIGHT_ACCURACY_ALGORITHM,
  kind: "live",
  key: "shared-deploy",
  repositoryId: "repo-node",
  headSha: "a".repeat(40),
  runKey: null,
  target: "production-target",
  pr: 7,
  at,
  predicted: Date.parse(deployedAt) - 30_000,
};
const frame = (source = shippingBoard()): InflightAccuracyFrame => ({
  generation: "after-deploy",
  effectiveAt: now,
  algorithm: INFLIGHT_ACCURACY_ALGORITHM,
  target: { key: "production-target", environment: "production" },
  board: source,
});
const log = () => ({ ...emptyInflightEstimateLog(), open: [estimate] });

await test("the same actual target replacement used for registry selection supplies the scored outcome", () => {
  const source = targetedReplacement();
  const result = trackInflightAccuracy(log(), frame(shippingBoard(source)), now);
  assert.equal(result.log.scored[0]?.actual, Date.parse("2026-11-30T10:24:00.000Z"));
  const wrongTarget = {
    ...source,
    runs: source.runs.map((item) =>
      item.run.id === 102
        ? {
            ...item,
            deployments: item.deployments.map((deployment) => ({
              ...deployment,
              environment: "staging",
            })),
          }
        : item,
    ),
  };
  assert.equal(
    trackInflightAccuracy(log(), frame(shippingBoard(wrongTarget)), now).accuracy.live,
    null,
  );
});
await test("a successful exact target report on the proven shared shipper scores the observed forecast once", () => {
  const first = trackInflightAccuracy(log(), frame(), now);
  assert.equal(first.accuracy.live?.estimates, 1);
  assert.equal(first.accuracy.live.medianAbsSec, 30);
  assert.equal(first.log.scored[0]?.actual, Date.parse(deployedAt));
  assert.equal(trackInflightAccuracy(first.log, frame(), now).accuracy.live?.estimates, 1);
});

await test("the later proven target deployment scores even when the earlier exact-merge build already succeeded", () => {
  const source = shipping();
  const first = source.runs[0]!;
  const own: RepositoryBoardShippingRun = {
    ...first,
    run: {
      ...first.run,
      conclusion: "success",
      jobs: first.run.jobs.map((job): WorkflowJob => ({ ...job, conclusion: "success" })),
    },
  };
  const result = trackInflightAccuracy(
    log(),
    frame(shippingBoard({ ...source, runs: [own, source.runs[1]!] })),
    now,
  );
  assert.equal(result.accuracy.live?.estimates, 1);
  assert.equal(result.log.scored[0]?.actual, Date.parse(deployedAt));
});

await test("unrelated, superseded, foreign, wrong-environment and pre-estimate deployment reports never score a shared shipper", () => {
  const source = shipping();
  const replacement = source.runs[1]!;
  for (const candidate of [
    { ...replacement, commitHistory: { ...replacement.commitHistory, commits: [replacementSha] } },
    {
      ...replacement,
      deployments: replacement.deployments.map((item) => ({ ...item, environment: "staging" })),
    },
    {
      ...replacement,
      deployments: replacement.deployments.map((item) => ({ ...item, state: "inactive" })),
    },
    {
      ...replacement,
      deployments: replacement.deployments.map((item) => ({ ...item, state: "pending" })),
    },
    {
      ...replacement,
      deployments: replacement.deployments.map((item) => ({ ...item, repositoryId: "foreign" })),
    },
    {
      ...replacement,
      deployments: replacement.deployments.map((item) => ({
        ...item,
        observedAt: "2026-11-30T09:58:00.000Z",
      })),
    },
    {
      ...replacement,
      deployments: replacement.deployments.map((item) => ({
        ...item,
        observedAt: "2026-11-30T10:12:00.000Z",
      })),
    },
    {
      ...replacement,
      deployments: replacement.deployments.map((item) => ({
        ...item,
        observedAt: "2026-11-30T12:01:00.000Z",
      })),
    },
  ]) {
    const value = shippingBoard({ ...source, runs: [source.runs[0]!, candidate] });
    assert.equal(trackInflightAccuracy(log(), frame(value), now).accuracy.live, null);
  }
  const staleLegacy = shippingBoard({
    ...source,
    runs: [source.runs[0]!, { ...replacement, deployments: [] }],
  });
  const withOldReport = {
    ...staleLegacy,
    pullRequests: staleLegacy.pullRequests.map((pr) => ({
      ...pr,
      ci: {
        runs: [],
        coverage: "complete" as const,
        deployments: {
          coverage: "complete" as const,
          items: [
            {
              id: 1,
              sha: mergeA,
              environment: "production",
              createdAt: deployedAt,
              coverage: "complete" as const,
              statuses: [{ id: 1, state: "success" as const, createdAt: deployedAt }],
            },
          ],
        },
      },
    })),
  };
  assert.equal(trackInflightAccuracy(log(), frame(withOldReport), now).accuracy.live, null);
  assert.equal(
    trackInflightAccuracy(
      log(),
      { ...frame(), target: { key: "other", environment: "production" } },
      now,
    ).accuracy.live,
    null,
  );
});

await test("a first observation after inactivity scores the earliest proven success once", () => {
  const source = inactiveShipping();
  const observed = frame(shippingBoard(source));
  const first = trackInflightAccuracy(log(), observed, now);
  assert.equal(first.accuracy.live?.estimates, 1);
  assert.equal(first.accuracy.live.medianAbsSec, 30);
  assert.equal(first.log.scored[0]?.actual, Date.parse(deployedAt));
  assert.equal(trackInflightAccuracy(first.log, observed, now).accuracy.live?.estimates, 1);
  const incomplete = {
    ...source,
    runs: source.runs.map((item) => ({
      ...item,
      deployments: item.deployments.map((deployment) => ({
        ...deployment,
        statusHistory: { ...deployment.statusHistory!, coverage: "partial" as const },
      })),
    })),
  };
  assert.equal(
    trackInflightAccuracy(log(), frame(shippingBoard(incomplete)), now).accuracy.live,
    null,
  );
});
