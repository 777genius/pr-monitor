import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildInflightRows,
  inflightDeploys,
  projectRepositoryBoardToInflight,
  repositoryBoardProductionCommit,
  summarizeInflightRows,
  type RepositoryBoardShippingRun,
  type WorkflowJob,
  type WorkflowRun,
} from "../../../src/index.js";
import { generatedAt } from "./repository-board-fixtures.js";
import {
  deployedAt,
  mergeA,
  mergeB,
  proof,
  replacementSha,
  shipping,
  shippingBoard,
  shipRun,
  targetedReplacement,
} from "./shipping-fixture.js";

await test("positive bounded ancestry links batched PRs to the same replacement and preserves the cancelled build", () => {
  const source = shippingBoard();
  const snapshot = projectRepositoryBoardToInflight(source);
  const first = snapshot.prs[0]!;
  assert.equal(first.shippedBy?.runId, 101);
  assert.deepEqual(first.shippedBy.withPrs, [8]);
  assert.deepEqual(snapshot.prs[1]?.shippedBy?.withPrs, [7]);
  assert.equal(first.spans.find((span) => span.outcome === "cancelled")?.current, false);
  assert.equal(first.spans.find((span) => span.kind === "deploy")?.end, deployedAt);
  assert.equal(first.markers.find((marker) => marker.kind === "deployed")?.at, deployedAt);
  assert.equal(repositoryBoardProductionCommit(source, "production"), replacementSha);
  const rows = buildInflightRows(snapshot, Date.parse(generatedAt));
  assert.equal(
    rows.every((row) => row.status.kind !== "live"),
    true,
  );
  assert.equal(
    rows.every((row) => row.status.text === "Deployment completed"),
    true,
  );
  assert.equal(summarizeInflightRows(rows).landed, 2);
  assert.equal(summarizeInflightRows(rows).lastDeploy, Date.parse(deployedAt));
  assert.deepEqual(
    inflightDeploys(rows).map((deploy) => deploy.prs.map((item) => item.number)),
    [[7, 8]],
  );
});

await test("cancelled target runs prefer a proven target replacement over an intermediate successful generic build", () => {
  const source = targetedReplacement();
  const board = shippingBoard(source);
  const snapshot = projectRepositoryBoardToInflight(board);
  assert.equal(snapshot.prs.find((pr) => pr.number === 7)?.shippedBy?.runId, 102);
  assert.equal(repositoryBoardProductionCommit(board, "production"), "f".repeat(40));
  assert.equal(
    snapshot.prs[0]?.spans.find((span) => span.kind === "deploy")?.end,
    "2026-11-30T10:24:00.000Z",
  );
  const fallback = shippingBoard({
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
  });
  assert.equal(
    projectRepositoryBoardToInflight(fallback).prs.find((pr) => pr.number === 7)?.shippedBy?.runId,
    101,
  );
});

await test("only fresh health of the proven shared commit establishes live and rollback keeps later merges unproven", () => {
  const source = shippingBoard();
  const observed = (commit: string, healthy: boolean | null, observedAt = generatedAt) =>
    projectRepositoryBoardToInflight({
      ...source,
      production: { ...source.production!, health: { commit, healthy, observedAt } },
    });
  const rows = buildInflightRows(observed(replacementSha, true), Date.parse(generatedAt));
  assert.equal(
    rows.every((row) => row.status.kind === "live"),
    true,
  );
  const rollback = buildInflightRows(observed(mergeA, true), Date.parse(generatedAt));
  assert.equal(rollback.find((row) => row.pr.number === 7)?.status.kind, "live");
  assert.notEqual(rollback.find((row) => row.pr.number === 8)?.status.kind, "live");
  for (const snapshot of [
    observed(replacementSha, null),
    observed(replacementSha, false),
    observed(replacementSha, true, "2026-11-30T11:50:00.000Z"),
    observed("f".repeat(40), true),
  ]) {
    assert.equal(
      buildInflightRows(snapshot, Date.parse(generatedAt)).some(
        (row) => row.status.kind === "live",
      ),
      false,
    );
  }
});

await test("unrelated later pushes, missing merge ancestry and a different workflow never prove replacement", () => {
  const initial = shipping();
  const replacement = initial.runs[1]!;
  const unrelated = proof(shipRun(102, "f".repeat(40), { createdAt: "2026-11-30T11:00:00.000Z" }), [
    "f".repeat(40),
  ]);
  const withUnrelated = projectRepositoryBoardToInflight(
    shippingBoard({ ...initial, runs: [...initial.runs, unrelated] }),
  );
  assert.equal(withUnrelated.prs[0]?.shippedBy?.runId, 101);
  for (const candidate of [
    {
      ...replacement,
      commitHistory: { ...replacement.commitHistory, commits: [replacementSha, mergeB] },
    },
    { ...replacement, run: { ...replacement.run, workflowId: 20 }, deployments: [] },
    { ...replacement, run: { ...replacement.run, headBranch: "other" } },
    { ...replacement, commitHistory: { ...replacement.commitHistory, headSha: mergeA } },
  ]) {
    const result = projectRepositoryBoardToInflight(
      shippingBoard({ ...initial, runs: [initial.runs[0]!, candidate] }),
    );
    assert.notEqual(result.prs[0]?.shippedBy?.runId, 101);
  }
  for (const source of [
    { ...initial, repositoryId: "foreign" },
    { ...initial, observedAt: "2026-11-30T11:50:00.000Z" },
  ]) {
    const raw = shippingBoard(source);
    assert.equal(projectRepositoryBoardToInflight(raw).prs[0]?.shippedBy, null);
    assert.equal(repositoryBoardProductionCommit(raw, "production"), mergeB);
  }
});

await test("generic successful workflows, unknown deployment status and incomplete jobs cannot establish deployment", () => {
  const source = shipping();
  const replacement = source.runs[1]!;
  for (const item of [
    { ...replacement, deployments: [] },
    { ...replacement, run: { ...replacement.run, jobsCoverage: "partial" as const } },
    {
      ...replacement,
      deployments: replacement.deployments.map((value) => ({ ...value, state: "unknown" })),
    },
    {
      ...replacement,
      deployments: replacement.deployments.map((value) => ({ ...value, environment: "staging" })),
    },
    {
      ...replacement,
      deployments: replacement.deployments.map((value) => ({ ...value, sha: mergeA })),
    },
  ]) {
    const snapshot = projectRepositoryBoardToInflight(
      shippingBoard({ ...source, runs: [source.runs[0]!, item] }),
    );
    assert.equal(
      snapshot.prs.flatMap((pr) => pr.spans).some((span) => span.kind === "deploy"),
      false,
    );
    assert.equal(
      buildInflightRows(snapshot, Date.parse(generatedAt)).some(
        (row) => row.status.kind === "live",
      ),
      false,
    );
  }
});

await test("explicit job policy maps deployments without GitHub Deployment records but never fabricates current health", () => {
  const source = shipping();
  const raw = shippingBoard({
    ...source,
    policy: { deployment: { workflowId: 10, jobNames: ["Deploy service"] } },
    runs: source.runs.map((item) => ({ ...item, deployments: [] })),
  });
  const snapshot = projectRepositoryBoardToInflight(raw);
  assert.equal(
    snapshot.prs[0]?.spans.some((span) => span.kind === "deploy"),
    true,
  );
  assert.equal(
    buildInflightRows(snapshot, Date.parse(generatedAt)).some((row) => row.status.kind === "live"),
    false,
  );
});

await test("explicit deployment jobs admit the host's 25-name boundary and reject a larger mapping", () => {
  for (const count of [25, 26]) {
    const source = shipping();
    const item = source.runs[1]!;
    const jobs = Array.from({ length: count }, (_, index) => ({
      ...item.run.jobs[1]!,
      id: 20_000 + index,
      name: `Deploy ${index}`,
    }));
    const raw = shippingBoard({
      ...source,
      policy: {
        deployment: { workflowId: item.run.workflowId, jobNames: jobs.map((job) => job.name) },
      },
      runs: [
        source.runs[0]!,
        { ...item, run: { ...item.run, jobs: [item.run.jobs[0]!, ...jobs] }, deployments: [] },
      ],
    });
    const snapshot = projectRepositoryBoardToInflight(raw);
    const deploy = snapshot.prs[0]?.spans.find((span) => span.kind === "deploy");
    assert.equal(deploy?.lanes?.length ?? 0, count === 25 ? 25 : 0);
  }
});

await test("deployment progress, failure and rollback stay separate from successful verification and current health", () => {
  const source = shipping();
  const item = source.runs[1]!;
  for (const [state, outcome, status] of [
    ["pending", "running", "deploying"],
    ["failure", "failure", "failed"],
    ["inactive", "cancelled", "merged"],
  ] as const) {
    const snapshot = projectRepositoryBoardToInflight(
      shippingBoard({
        ...source,
        runs: [
          source.runs[0]!,
          { ...item, deployments: item.deployments.map((value) => ({ ...value, state })) },
        ],
      }),
    );
    assert.equal(snapshot.prs[0]?.spans.find((span) => span.kind === "deploy")?.outcome, outcome);
    assert.equal(buildInflightRows(snapshot, Date.parse(generatedAt))[0]?.status.kind, status);
  }
  const failedBuild = projectRepositoryBoardToInflight(
    shippingBoard({
      ...source,
      runs: [
        source.runs[0]!,
        {
          ...item,
          run: {
            ...item.run,
            jobs: item.run.jobs.map((job) =>
              job.name === "Build" ? { ...job, conclusion: "failure" } : job,
            ),
          },
        },
      ],
    }),
  );
  assert.equal(
    buildInflightRows(failedBuild, Date.parse(generatedAt))[0]?.status.text,
    "Default-branch CI failed",
  );
  const premature = projectRepositoryBoardToInflight(
    shippingBoard({
      ...source,
      runs: [
        source.runs[0]!,
        {
          ...item,
          deployments: item.deployments.map((value) => ({
            ...value,
            observedAt: "2026-11-30T10:12:00.000Z",
          })),
        },
      ],
    }),
  );
  assert.equal(
    premature.prs[0]?.spans.some((span) => span.kind === "deploy"),
    false,
  );
});

await test("an actual target deployment outranks an earlier successful non-deploying build but preserves a genuine earlier deployment", () => {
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
  const later = source.runs[1]!;
  const value = shippingBoard({ ...source, runs: [own, later] });
  const single = { ...value, pullRequests: value.pullRequests.filter((pr) => pr.number === 7) };
  assert.equal(projectRepositoryBoardToInflight(single).prs[0]?.shippedBy?.runId, later.run.id);
  assert.equal(repositoryBoardProductionCommit(single, "production"), replacementSha);
  for (const candidate of [
    {
      ...later,
      deployments: later.deployments.map((deployment) => ({
        ...deployment,
        environment: "staging",
      })),
    },
    { ...later, commitHistory: { ...later.commitHistory, commits: [replacementSha, mergeB] } },
  ]) {
    const raw = { ...single, shipping: { ...source, runs: [own, candidate] } };
    assert.equal(projectRepositoryBoardToInflight(raw).prs[0]?.shippedBy?.runId, own.run.id);
    assert.equal(repositoryBoardProductionCommit(raw, "production"), mergeA);
  }
  const deployed = {
    ...own,
    deployments: [
      {
        ...later.deployments[0]!,
        id: "DEP_earlier",
        jobId: own.run.jobs[0]!.id,
        sha: mergeA,
        observedAt: "2026-11-30T10:05:00.000Z",
      },
    ],
  };
  const alreadyShipped = { ...single, shipping: { ...source, runs: [deployed, later] } };
  assert.equal(
    projectRepositoryBoardToInflight(alreadyShipped).prs[0]?.shippedBy?.runId,
    own.run.id,
  );
  assert.equal(repositoryBoardProductionCommit(alreadyShipped, "production"), mergeA);
});

await test("a positively replaced failed build remains historical without hiding deployment or unrelated workflow failures", () => {
  const source = shipping();
  const first = source.runs[0]!;
  const failed: RepositoryBoardShippingRun = {
    ...first,
    run: {
      ...first.run,
      conclusion: "failure",
      jobs: first.run.jobs.map((job): WorkflowJob => ({ ...job, conclusion: "failure" })),
    },
  };
  const value = shippingBoard({ ...source, runs: [failed, source.runs[1]!] });
  const snapshot = projectRepositoryBoardToInflight(value);
  const row = buildInflightRows(snapshot, Date.parse(generatedAt)).find(
    (item) => item.pr.number === 7,
  )!;
  assert.equal(row.status.text, "Deployment completed");
  assert.equal(row.pr.spans.find((span) => span.outcome === "failure")?.current, false);
  assert.equal(
    row.pr.workflowReports?.some((report) => report.conclusion === "failure"),
    false,
  );
  const independent = {
    ...failed.run,
    id: 105,
    nodeId: "WFR_105",
    workflowId: 99,
    url: "https://github.com/example/project/actions/runs/105/attempts/1",
  };
  const withIndependent = {
    ...value,
    pullRequests: value.pullRequests.map((pr) =>
      pr.number === 7 ? { ...pr, ci: { ...pr.ci!, runs: [...pr.ci!.runs, independent] } } : pr,
    ),
  };
  const independentRow = buildInflightRows(
    projectRepositoryBoardToInflight(withIndependent),
    Date.parse(generatedAt),
  ).find((item) => item.pr.number === 7)!;
  assert.equal(independentRow.status.text, "Default-branch CI failed");
  assert.equal(
    independentRow.pr.spans.some(
      (span) => span.current === true && span.url === independent.url && span.outcome === "failure",
    ),
    true,
  );
});

await test("a verification job without a start cannot become success when deployment timing is split", () => {
  const source = shipping();
  const item = source.runs[1]!;
  const missing: WorkflowJob = {
    ...item.run.jobs[0]!,
    id: 9001,
    name: "Waiting verification",
    status: "queued",
    conclusion: null,
    startedAt: null,
    completedAt: null,
  };
  const active: RepositoryBoardShippingRun = {
    ...item,
    run: {
      ...item.run,
      status: "in_progress",
      conclusion: null,
      jobs: [
        item.run.jobs[0]!,
        missing,
        { ...item.run.jobs[1]!, status: "in_progress", conclusion: null, completedAt: null },
      ],
    },
    deployments: item.deployments.map((deployment) => ({ ...deployment, state: "in_progress" })),
  };
  const result = projectRepositoryBoardToInflight(
    shippingBoard({ ...source, runs: [source.runs[0]!, active] }),
  );
  assert.equal(
    result.prs[0]?.spans.some((span) => span.kind === "deploy"),
    false,
  );
  const verification = result.prs[0].spans.find(
    (span) => span.current === true && span.kind === "verify",
  );
  assert.equal(verification?.outcome, "running");
  assert.equal(verification.end, null);
  const skipped: RepositoryBoardShippingRun = {
    ...active,
    run: {
      ...active.run,
      jobs: active.run.jobs.map((job): WorkflowJob =>
        job.id === missing.id ? { ...job, status: "completed", conclusion: "skipped" } : job,
      ),
    },
  };
  const explicitSkip = projectRepositoryBoardToInflight(
    shippingBoard({ ...source, runs: [source.runs[0]!, skipped] }),
  );
  assert.equal(
    explicitSkip.prs[0]?.spans.find((span) => span.kind === "deploy")?.outcome,
    "running",
  );
});

await test("a proven newer attempt retires only the same run's earlier attempt observed during the refresh", () => {
  const old = shipping().runs[0]!;
  const failed: WorkflowRun = {
    ...old.run,
    conclusion: "failure",
    jobs: old.run.jobs.map((job): WorkflowJob => ({ ...job, conclusion: "failure" })),
  };
  const rerun = proof(
    shipRun(failed.id, mergeA, {
      attempt: 2,
      createdAt: failed.createdAt,
      url: `https://github.com/example/project/actions/runs/${failed.id}/attempts/2`,
    }),
    [mergeA],
  );
  const source = shipping();
  const value = shippingBoard({ ...source, runs: [rerun] });
  const single = {
    ...value,
    pullRequests: value.pullRequests
      .filter((pr) => pr.number === 7)
      .map((pr) => ({ ...pr, ci: { coverage: "complete" as const, runs: [failed] } })),
  };
  const row = buildInflightRows(
    projectRepositoryBoardToInflight(single),
    Date.parse(generatedAt),
  )[0]!;
  assert.equal(row.status.text, "Deployment completed");
  assert.equal(row.pr.spans.find((span) => span.outcome === "failure")?.current, false);
  assert.equal(
    row.pr.workflowReports?.some((report) => report.conclusion === "failure"),
    false,
  );
  const unrelated = {
    ...failed,
    id: 106,
    nodeId: "WFR_106",
    url: "https://github.com/example/project/actions/runs/106/attempts/1",
  };
  const another = {
    ...single,
    pullRequests: single.pullRequests.map((pr) => ({
      ...pr,
      ci: { ...pr.ci, runs: [...pr.ci.runs, unrelated] },
    })),
  };
  const independent = buildInflightRows(
    projectRepositoryBoardToInflight(another),
    Date.parse(generatedAt),
  )[0]!;
  assert.equal(independent.status.text, "Default-branch CI failed");
});
