import assert from "node:assert/strict";
import { test } from "node:test";
import { buildInflightRows, projectRepositoryBoardToInflight } from "@pr-monitor/core";
import { isGitHubReadPath } from "../../../src/index.js";
import { now } from "./board-fixture.js";
import {
  mergeA,
  newId,
  replacement,
  shippingFixture,
  type ShippingProofNode,
  type ShippingRawJob,
} from "./shipping-fixture.js";

await test("raw run, exact-attempt jobs and repository-bound GraphQL ancestry project one shared replacement", async () => {
  const source = shippingFixture();
  const result = await source.read();
  assert.ok(result.ok);
  assert.equal(result.value.shipping?.coverage, "partial");
  assert.equal(result.value.shipping.runs.length, 2);
  const snapshot = projectRepositoryBoardToInflight({
    ...result.value,
    production: {
      environment: "production",
      observedAt: now,
      health: null,
      registry: null,
    },
  });
  assert.deepEqual(
    snapshot.prs.map((pr) => pr.shippedBy?.runId),
    [newId, newId],
  );
  assert.deepEqual(snapshot.prs.find((pr) => pr.number === 7)?.shippedBy?.withPrs, [8]);
  assert.deepEqual(snapshot.prs.find((pr) => pr.number === 8)?.shippedBy?.withPrs, [7]);
  assert.equal(snapshot.prs[0]?.spans.find((span) => span.kind === "deploy")?.outcome, "success");
  assert.equal(
    buildInflightRows(snapshot, Date.parse(now)).some((row) => row.status.kind === "live"),
    false,
  );
  assert.equal(
    source.graphs.filter((request) => request.operation === "repository-board-shipping").length,
    1,
  );
  assert.equal(source.graphs.length <= 40, true);
  assert.equal(source.rest.length <= 60, true);
});

await test("a foreign repository inside the new proof retires the board instead of publishing partial identities", async () => {
  for (const proof of [
    (value: ShippingProofNode) => ({
      ...value,
      checkSuite: {
        ...value.checkSuite,
        repository: { ...value.checkSuite.repository, id: "foreign-repository" },
      },
    }),
    (value: ShippingProofNode) => ({
      ...value,
      checkSuite: {
        ...value.checkSuite,
        commit: { ...value.checkSuite.commit, repository: { id: "foreign-repository" } },
      },
    }),
    (value: ShippingProofNode) => ({
      ...value,
      checkSuite: {
        ...value.checkSuite,
        checkRuns: {
          ...value.checkSuite.checkRuns,
          nodes: value.checkSuite.checkRuns.nodes.map((check) => ({
            ...check,
            repository: { id: "foreign-repository" },
          })),
        },
      },
    }),
  ]) {
    const result = await shippingFixture({ proof }).read();
    assert.equal(result.ok, false);
    assert.equal(result.error.kind, "invalid_request");
  }
});

await test("run identity, branch, workflow, commit, state and GraphQL errors must agree before any shipping proof is admitted", async () => {
  const changes: ((value: ShippingProofNode) => unknown)[] = [
    (value) => ({ ...value, runAttempt: 2 }),
    (value) => ({ ...value, workflow: { databaseId: 99 } }),
    (value) => ({ ...value, checkSuite: { ...value.checkSuite, branch: { name: "other" } } }),
    (value) => ({
      ...value,
      checkSuite: {
        ...value.checkSuite,
        commit: { ...value.checkSuite.commit, oid: "f".repeat(40) },
      },
    }),
    (value) => ({ ...value, url: `https://github.com/foreign/project/actions/runs/${newId}` }),
    (value) => ({ ...value, event: "pull_request" }),
    (value) => ({ ...value, checkSuite: { ...value.checkSuite, status: "IN_PROGRESS" } }),
  ];
  for (const source of [
    ...changes.map((proof) => shippingFixture({ proof })),
    shippingFixture({ graphError: true }),
  ]) {
    const result = await source.read();
    assert.ok(result.ok);
    assert.equal(result.value.shipping?.coverage, "unavailable");
    assert.deepEqual(result.value.shipping.runs, []);
  }
});

await test("a different check node, attempt or head cannot borrow a deployment job from a run", async () => {
  const changes: ((value: ShippingRawJob) => unknown)[] = [
    (value) => ({ ...value, node_id: `WorkflowJob_${value.id}` }),
    (value) => ({ ...value, run_attempt: 2 }),
    (value) => ({ ...value, head_sha: "f".repeat(40) }),
  ];
  for (const job of changes) {
    const result = await shippingFixture({ job }).read();
    assert.ok(result.ok);
    const snapshot = projectRepositoryBoardToInflight({
      ...result.value,
      production: {
        environment: "production",
        observedAt: now,
        health: null,
        registry: null,
      },
    });
    assert.equal(
      snapshot.prs.flatMap((pr) => pr.spans).some((span) => span.kind === "deploy"),
      false,
    );
  }
});

await test("missing positive ancestry and exhausted optional proof budgets remain explicit unknown states", async () => {
  const source = shippingFixture({
    proof: (value) =>
      value.id === `WFR_${newId}`
        ? {
            ...value,
            checkSuite: {
              ...value.checkSuite,
              commit: {
                ...value.checkSuite.commit,
                history: {
                  ...value.checkSuite.commit.history,
                  nodes: value.checkSuite.commit.history.nodes.filter(
                    (commit) => commit.oid !== mergeA,
                  ),
                },
              },
            },
          }
        : value,
  });
  const result = await source.read();
  assert.ok(result.ok);
  assert.notEqual(
    projectRepositoryBoardToInflight(result.value).prs.find((pr) => pr.number === 7)?.shippedBy
      ?.sha,
    replacement,
  );
  const bounded = shippingFixture({ maximum: 3 });
  const limited = await bounded.read();
  assert.ok(limited.ok);
  assert.equal(limited.value.coverage.metadata, "complete");
  assert.equal(limited.value.pullRequests.length, 2);
  assert.equal(limited.value.shipping?.coverage, "unavailable");
  assert.equal(bounded.graphs.length, 3);
  assert.equal(
    limited.value.issues.some((issue) => issue.code === "truncated"),
    true,
  );
});

await test("shipping authorization and throttling failures remain terminal for the active board read", async () => {
  for (const [status, kind] of [
    [401, "unauthorized"],
    [403, "forbidden"],
    [429, "rate_limited"],
  ] as const) {
    const result = await shippingFixture({ status }).read();
    assert.equal(result.ok, false);
    assert.equal(result.error.kind, kind);
  }
});

await test("shipping query encoding admits Git default refs while retaining a fixed endpoint and one-page read", () => {
  const prefix = "/repos/example/project/actions/runs?event=push&branch=";
  const suffix = "&per_page=100&page=1";
  for (const branch of ["main", "_default", "release/stable", "реліз/основна"]) {
    assert.equal(isGitHubReadPath(prefix + encodeURIComponent(branch) + suffix), true);
  }
  for (const path of [
    prefix + "main&per_page=100&page=2",
    prefix + "main&branch=other" + suffix,
    prefix + "main&event=pull_request" + suffix,
    prefix + "main%3Fpage%3D2" + suffix,
    prefix + "a%2F..%2Fb" + suffix,
    prefix + "main%00" + suffix,
    prefix.replace("example", "%65xample") + "main" + suffix,
  ]) {
    assert.equal(isGitHubReadPath(path), false);
  }
});
