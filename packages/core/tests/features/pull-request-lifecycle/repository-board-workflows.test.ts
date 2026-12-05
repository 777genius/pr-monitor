import assert from "node:assert/strict";
import { test } from "node:test";
import { buildInflightRows, projectRepositoryBoardToInflight } from "../../../src/index.js";
import { generatedAt, pr, board, workflowRun } from "./repository-board-fixtures.js";

await test("workflow spans retain attempts and never use updatedAt as their end", () => {
  const original = workflowRun();
  const retry = workflowRun({
    attempt: 2,
    status: "in_progress",
    conclusion: null,
    startedAt: "2026-11-30T11:00:00Z",
    jobs: [],
  });
  const projected = projectRepositoryBoardToInflight(
    board([pr({ ci: { runs: [original, retry], coverage: "complete" } })]),
  );
  const spans = projected.prs[0]!.spans;
  assert.equal(spans.length, 2);
  assert.equal(spans[0]?.end, "2026-11-30T09:04:00.000Z");
  assert.equal(spans[0].current, false);
  assert.equal(spans[1]?.current, true);
  assert.notEqual(spans[0].id, spans[1].id);
  assert.equal(spans[1].workflow, null);
  const row = buildInflightRows(projected, Date.parse(generatedAt))[0]!;
  assert.equal(row.status.kind, "checks");
  assert.equal(row.forecast.overdueBy, 0);
  assert.equal(row.forecast.landsAt, null);
});

await test("independent failed workflow cannot be masked by a newer green run", () => {
  const failed = workflowRun();
  const success = workflowRun({
    id: 101,
    workflowId: 2,
    conclusion: "success",
    startedAt: "2026-11-30T10:00:00Z",
    jobs: [
      {
        ...failed.jobs[0]!,
        id: 2,
        conclusion: "success",
        startedAt: "2026-11-30T10:00:00Z",
        completedAt: "2026-11-30T10:04:00Z",
      },
    ],
  });
  const projected = projectRepositoryBoardToInflight(
    board([pr({ ci: { runs: [failed, success], coverage: "complete" } })]),
  );
  assert.equal(buildInflightRows(projected, Date.parse(generatedAt))[0]?.status.kind, "failed");
});

await test("partial jobs, stale heads and queued reruns without attempt timestamps do not invent spans", () => {
  const runs = [
    workflowRun({ jobsCoverage: "partial" }),
    workflowRun({ id: 101, headSha: "b".repeat(40) }),
    workflowRun({
      id: 102,
      attempt: 2,
      status: "queued",
      startedAt: null,
      conclusion: null,
      jobs: [],
    }),
  ];
  const projected = projectRepositoryBoardToInflight(
    board([pr({ ci: { runs, coverage: "partial" } })]),
  );
  assert.deepEqual(projected.prs[0]?.spans, []);
  const row = buildInflightRows(projected, Date.parse(generatedAt))[0];
  assert.equal(row?.status.kind, "failed");
  assert.match(row.status.fact ?? "", /Tests/);
});

await test("retained stale CI attempts are history and never a current failure", () => {
  const failed = pr({ ci: { runs: [workflowRun()], coverage: "partial", stale: true } });
  const projected = projectRepositoryBoardToInflight(board([failed]));
  const row = buildInflightRows(projected, Date.parse(generatedAt))[0]!;
  assert.equal(row.pr.spans[0]?.current, false);
  assert.notEqual(row.status.kind, "failed");
  assert.equal(row.forecast.landsAt, null);
});

await test("external status failure without timestamps overrides green workflow evidence without inventing spans", () => {
  const item = pr({
    ci: {
      coverage: "complete",
      checksCoverage: "complete",
      runs: [],
      checks: [
        {
          id: "external",
          context: "status:external",
          name: "External CI",
          headSha: "a".repeat(40),
          status: "completed",
          conclusion: "failure",
          startedAt: null,
          completedAt: null,
          url: null,
          source: "status",
        },
      ],
    },
  });
  const projected = projectRepositoryBoardToInflight(board([item]));
  const row = buildInflightRows(projected, Date.parse(generatedAt))[0]!;
  assert.equal(row.status.kind, "failed");
  assert.match(row.status.fact ?? "", /External CI/);
  assert.deepEqual(row.pr.spans, []);
  assert.equal(row.forecast.landsAt, null);
  const stale = projectRepositoryBoardToInflight(
    board([{ ...item, ci: { ...item.ci!, stale: true } }]),
  );
  assert.notEqual(buildInflightRows(stale, Date.parse(generatedAt))[0]?.status.kind, "failed");
});

await test("ready-to-queue requires a fresh provider-clean state and complete exact-head CI", () => {
  const success = workflowRun({
    conclusion: "success",
    jobs: [{ ...workflowRun().jobs[0]!, conclusion: "success" }],
  });
  const ci = {
    coverage: "complete" as const,
    checksCoverage: "complete" as const,
    mergeStateConfirmed: true,
    runs: [success],
    checks: [
      {
        id: "status",
        context: "status:external",
        name: "CI",
        headSha: "a".repeat(40),
        status: "completed" as const,
        conclusion: "success" as const,
        startedAt: null,
        completedAt: null,
        url: null,
        source: "status" as const,
      },
    ],
  };
  const item = pr({ ci });
  const row = buildInflightRows(
    projectRepositoryBoardToInflight(board([item])),
    Date.parse(generatedAt),
  )[0]!;
  assert.equal(row.status.kind, "green");
  assert.deepEqual(row.pr.needsYou, ["ready-to-merge"]);
  assert.equal(
    row.pr.spans.some((span) => span.kind === "ready"),
    false,
  );
  for (const changed of [
    pr({ ci: { ...ci, mergeStateConfirmed: false } }),
    pr({ ci: { ...ci, checksCoverage: "partial" } }),
    pr({ ci: { ...ci, stale: true } }),
    pr({ ci, draft: true }),
    pr({ ci, reviewThreadsComplete: false }),
    pr({ ci: { ...ci, runs: [{ ...success, jobs: [] }] } }),
  ]) {
    assert.notEqual(
      buildInflightRows(
        projectRepositoryBoardToInflight(board([changed])),
        Date.parse(generatedAt),
      )[0]?.status.kind,
      "green",
    );
  }
});

await test("current failure remains visible when job completion geometry is unavailable", () => {
  const item = pr({
    ci: { coverage: "partial", runs: [workflowRun({ jobsCoverage: "partial", jobs: [] })] },
  });
  const row = buildInflightRows(
    projectRepositoryBoardToInflight(board([item])),
    Date.parse(generatedAt),
  )[0]!;
  assert.equal(row.status.kind, "failed");
  assert.equal(row.pr.spans.length, 0);
  assert.equal(row.pr.workflowReports?.[0]?.conclusion, "failure");
  const retry = pr({
    ci: {
      coverage: "partial",
      runs: [
        workflowRun({ jobsCoverage: "partial", jobs: [] }),
        workflowRun({
          attempt: 2,
          status: "queued",
          conclusion: null,
          startedAt: "2026-11-30T09:01:00Z",
          jobs: [],
          jobsCoverage: "unavailable",
        }),
      ],
    },
  });
  const pending = buildInflightRows(
    projectRepositoryBoardToInflight(board([retry])),
    Date.parse(generatedAt),
  )[0]!;
  assert.equal(pending.status.kind, "checks");
  assert.equal(pending.pr.spans.length, 0);
  assert.equal(pending.pr.workflowReports?.[0]?.status, "queued");
  assert.equal(pending.forecast.landsAt, null);
});
