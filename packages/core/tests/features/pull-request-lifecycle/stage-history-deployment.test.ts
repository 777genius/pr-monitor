import assert from "node:assert/strict";
import { test } from "node:test";
import type { WorkflowRun } from "../../../src/index.js";
import { projectRepositoryBoardToInflight } from "../../../src/index.js";
import { board } from "./repository-board-fixtures.js";
import { historyRun, stageHistory } from "./stage-history-fixtures.js";

function deployment(id: number, verifySeconds: number, overrides: Partial<WorkflowRun> = {}) {
  const start = new Date(Date.parse("2026-11-30T00:00:00Z") + id * 60_000).toISOString();
  const run = historyRun({
    id,
    start,
    seconds: verifySeconds,
    overrides: { event: "push", headBranch: "main" },
  });
  const deployed = run.jobs[0]!.completedAt!;
  return {
    ...run,
    jobs: [
      ...run.jobs,
      {
        ...run.jobs[0]!,
        id: id * 10 + 1,
        name: "Production deployment",
        startedAt: deployed,
        completedAt: new Date(Date.parse(deployed) + 120_000).toISOString(),
      },
    ],
    ...overrides,
  };
}

const policy = { deployment: { workflowId: 1, jobNames: ["Production deployment"] } };

await test("default-branch timings split only explicit successful deployment jobs and use at most 25 recent pushes", () => {
  const runs = Array.from({ length: 26 }, (_, index) =>
    deployment(index + 1, index === 0 ? 9999 : 300),
  );
  const snapshot = projectRepositoryBoardToInflight(
    board([], { stageHistory: stageHistory(runs, { policy }) }),
  );
  assert.equal(snapshot.medians.verify, 300);
  assert.equal(snapshot.p90.verify, 300);
  assert.equal(snapshot.medians.deploy, 120);
  assert.equal(
    snapshot.stageHistory?.cohorts.find((cohort) => cohort.stage === "verify")?.sampleCount,
    25,
  );
  assert.equal(
    snapshot.stageHistory.cohorts.find((cohort) => cohort.stage === "deploy")?.sampleCount,
    25,
  );
});

await test("unconfigured names, non-default branches and another repository never establish deployment history", () => {
  const valid = deployment(1, 300);
  const runs = [
    deployment(2, 1, { headBranch: "release" }),
    deployment(3, 1, { headRepositoryId: "fork" }),
    deployment(4, 1, { workflowId: 2 }),
    deployment(5, 1, { jobs: [valid.jobs[0]!, { ...valid.jobs[1]!, name: "Deploy something" }] }),
  ];
  for (const history of [
    stageHistory([valid]),
    stageHistory(runs, { policy }),
    stageHistory([valid], {
      policy: {
        deployment: { workflowId: 1, jobNames: ["Production deployment", "Missing target"] },
      },
    }),
  ]) {
    const snapshot = projectRepositoryBoardToInflight(board([], { stageHistory: history }));
    assert.equal(snapshot.medians.verify, 0);
    assert.equal(snapshot.medians.deploy, 0);
  }
});
