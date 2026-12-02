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

type RawDeployment = NonNullable<
  ShippingProofNode["checkSuite"]["checkRuns"]["nodes"][number]["deployment"]
>;

function changedDeployment(
  change: (value: RawDeployment) => unknown,
  completeAncestry = false,
  observedAt = now,
) {
  return shippingFixture({
    observedAt,
    proof: (value) => ({
      ...value,
      checkSuite: {
        ...value.checkSuite,
        commit: {
          ...value.checkSuite.commit,
          history: {
            ...value.checkSuite.commit.history,
            pageInfo: { hasNextPage: !completeAncestry },
          },
        },
        checkRuns: {
          ...value.checkSuite.checkRuns,
          nodes: value.checkSuite.checkRuns.nodes.map((check) => ({
            ...check,
            deployment: check.deployment === null ? null : change(check.deployment),
          })),
        },
      },
    }),
  });
}

function inactiveDeployment(value: RawDeployment) {
  return {
    ...value,
    latestStatus: { state: "INACTIVE", createdAt: "2026-11-30T11:00:00.000Z" },
    statuses: {
      nodes: [
        {
          id: "STATUS_INACTIVE",
          state: "INACTIVE",
          environment: value.environment,
          createdAt: "2026-11-30T11:00:00.000Z",
        },
        { id: "STATUS_SUCCESS", ...value.latestStatus, environment: value.environment },
      ],
      pageInfo: { hasNextPage: false },
    },
  };
}

await test("raw inactive deployment statuses preserve the original success and keep current health unproven", async () => {
  const source = changedDeployment(inactiveDeployment, true);
  const result = await source.read();
  assert.ok(result.ok);
  assert.equal(result.value.shipping?.coverage, "complete");
  const deployment = result.value.shipping.runs.find((item) => item.run.id === newId)
    ?.deployments[0];
  assert.equal(deployment?.state, "inactive");
  assert.equal(deployment.statusHistory?.coverage, "complete");
  const snapshot = projectRepositoryBoardToInflight({
    ...result.value,
    production: { environment: "production", observedAt: now, health: null, registry: null },
  });
  const span = snapshot.prs[0]?.spans.find((item) => item.kind === "deploy");
  assert.equal(span?.outcome, "success");
  assert.equal(span.end, "2026-11-30T10:15:00.000Z");
  assert.equal(
    buildInflightRows(snapshot, Date.parse(now)).some((row) => row.status.kind === "live"),
    false,
  );
  assert.equal(
    source.graphs.filter((request) => request.operation === "repository-board-shipping").length,
    1,
  );
});

await test("bounded inactive status history retains explicit partial or unavailable coverage without losing run evidence", async () => {
  type History = ReturnType<typeof inactiveDeployment>["statuses"];
  const cases: { change: (value: History) => unknown; coverage: string }[] = [
    { change: () => null, coverage: "unavailable" },
    { change: (value) => ({ ...value, pageInfo: { hasNextPage: true } }), coverage: "partial" },
    { change: (value) => ({ ...value, nodes: [...value.nodes, null] }), coverage: "partial" },
    {
      change: (value) => ({ ...value, nodes: [...value.nodes, value.nodes[0]!] }),
      coverage: "unavailable",
    },
    {
      change: (value) => ({
        ...value,
        nodes: Array.from({ length: 21 }, (_, index) => ({
          ...value.nodes[1]!,
          id: `STATUS_${index}`,
        })),
      }),
      coverage: "unavailable",
    },
    {
      change: (value) => ({
        ...value,
        nodes: value.nodes.map((status) => ({ ...status, createdAt: "invalid" })),
      }),
      coverage: "unavailable",
    },
  ];
  for (const item of cases) {
    const result = await changedDeployment((value) => {
      const inactive = inactiveDeployment(value);
      return { ...inactive, statuses: item.change(inactive.statuses) };
    }, true).read();
    assert.ok(result.ok);
    assert.equal(result.value.shipping?.coverage, "partial");
    assert.equal(result.value.shipping.runs.length, 2);
    const deployment = result.value.shipping.runs.find((run) => run.run.id === newId)
      ?.deployments[0];
    assert.equal(deployment?.state, "inactive");
    assert.equal(deployment.statusHistory?.coverage, item.coverage);
  }
});

await test("nullable or changed historical environments cannot lend success to the current deployment target", async () => {
  for (const environment of [null, "staging"]) {
    const result = await changedDeployment((value) => {
      const inactive = inactiveDeployment(value);
      return {
        ...inactive,
        statuses: {
          ...inactive.statuses,
          nodes: inactive.statuses.nodes.map((status) => ({ ...status, environment })),
        },
      };
    }).read();
    assert.ok(result.ok);
    const snapshot = projectRepositoryBoardToInflight({
      ...result.value,
      production: { environment: "production", observedAt: now, health: null, registry: null },
    });
    assert.equal(
      snapshot.prs[0]?.spans.some((span) => span.kind === "deploy"),
      false,
    );
    assert.equal(
      snapshot.prs[0].markers.some((marker) => marker.kind === "deployed"),
      false,
    );
  }
});

await test("exhausted pagination cannot prove the first deployment success outside GitHub's status retention window", async () => {
  const observedAt = "2027-03-01T12:00:00.000Z";
  const result = await changedDeployment(
    (value) => {
      const inactive = inactiveDeployment(value);
      return {
        ...inactive,
        latestStatus: { state: "INACTIVE", createdAt: observedAt },
        statuses: {
          ...inactive.statuses,
          nodes: inactive.statuses.nodes.map((status) => ({
            ...status,
            createdAt: status.state === "SUCCESS" ? "2027-03-01T11:59:00.000Z" : observedAt,
          })),
        },
      };
    },
    true,
    observedAt,
  ).read();
  assert.ok(result.ok);
  assert.equal(result.value.shipping?.coverage, "partial");
  const deployment = result.value.shipping.runs.find((run) => run.run.id === newId)?.deployments[0];
  assert.equal(deployment?.state, "inactive");
  assert.equal(deployment.statusHistory?.coverage, "partial");
  const snapshot = projectRepositoryBoardToInflight({
    ...result.value,
    production: { environment: "production", observedAt, health: null, registry: null },
  });
  assert.equal(
    snapshot.prs[0]?.spans.some((span) => span.kind === "deploy"),
    false,
  );
  assert.equal(
    snapshot.prs[0].markers.some((marker) => marker.kind === "deployed"),
    false,
  );
});

await test("unneeded status history does not degrade an independently proven current successful deployment", async () => {
  for (const statuses of [null, { nodes: ["malformed"] }]) {
    const result = await changedDeployment((value) => ({ ...value, statuses }), true).read();
    assert.ok(result.ok);
    assert.equal(result.value.shipping?.coverage, "complete");
    const deployment = result.value.shipping.runs.find((run) => run.run.id === newId)
      ?.deployments[0];
    assert.equal(deployment?.state, "success");
    assert.equal(deployment.statusHistory, undefined);
  }
});
