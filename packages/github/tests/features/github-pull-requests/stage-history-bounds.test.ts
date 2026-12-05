import assert from "node:assert/strict";
import { test } from "node:test";
import { historyRun, historyReader } from "./stage-history-fixture.js";
import { ok } from "./board-fixture.js";

await test("history inventory stops at four provider pages and reports truncated coverage", async () => {
  const source = historyReader([], (request) => {
    if (!request.path.includes("status=success")) {
      return;
    }
    const page = Number(new URL(request.path, "https://api.github.com").searchParams.get("page"));
    return ok({
      total_count: 500,
      workflow_runs: Array.from({ length: 100 }, (_, index) =>
        historyRun(page * 100 + index + 1, { run_attempt: 2 }),
      ),
    });
  });
  const result = await source.read();
  assert.ok(result.ok);
  assert.equal(source.calls.length, 4);
  assert.equal(result.value.stageHistory?.coverage, "unavailable");
  assert.equal(result.value.stageHistory.runs.length, 0);
  assert.ok(result.value.issues.some((issue) => issue.code === "truncated"));
});

await test("repeated provider pages cannot duplicate history or claim that the inventory advanced", async () => {
  const source = historyReader([], (request) =>
    request.path.includes("status=success")
      ? {
          ...ok({
            total_count: 200,
            workflow_runs: Array.from({ length: 100 }, () => historyRun(1, { run_attempt: 2 })),
          }),
          headers: { link: '</ignored>; rel="next"' },
        }
      : undefined,
  );
  const result = await source.read();
  assert.ok(result.ok);
  assert.equal(source.calls.length, 2);
  assert.equal(result.value.stageHistory?.coverage, "unavailable");
  assert.ok(result.value.issues.some((issue) => issue.code === "truncated"));
});

await test("an authorized merge-group loads only its immutable workflow and confirms every job page", async () => {
  const run = historyRun(1, { event: "merge_group", path: ".github/workflows/ci.yml@main" });
  const yaml = "jobs: {tests: {name: Tests}}";
  const source = historyReader([run], (request) =>
    request.path.includes("/contents/")
      ? ok({
          type: "file",
          path: ".github/workflows/ci.yml",
          encoding: "base64",
          content: btoa(yaml),
          size: yaml.length,
          sha: "b".repeat(40),
        })
      : undefined,
  );
  const result = await source.read();
  assert.ok(result.ok);
  const definition = result.value.stageHistory?.runs[0]?.definition;
  assert.equal(definition?.commitSha, run.head_sha);
  assert.equal(definition.blobSha, "b".repeat(40));
  assert.equal(
    source.calls.find((call) => call.path.includes("/contents/"))?.path,
    "/repos/example/project/contents/.github/workflows/ci.yml?ref=" + run.head_sha,
  );
  assert.equal(result.value.stageHistory?.coverage, "complete");
});

await test("invalid deployment policy is rejected before any provider request", async () => {
  const source = historyReader([]);
  for (const policy of [
    { deployment: { workflowId: 0, jobNames: ["Deploy"] } },
    { deployment: { workflowId: 1, jobNames: [" "] } },
    { deployment: { workflowId: 1, jobNames: [] } },
    {
      deployment: {
        workflowId: 1,
        jobNames: Array.from({ length: 26 }, (_, index) => `Deploy ${index}`),
      },
    },
  ]) {
    const result = await source.read(policy);
    assert.equal(result.ok, false);
    assert.equal(source.calls.length, 0);
  }
});

await test("the host's maximum of 25 deployment jobs remains an accepted history policy", async () => {
  const source = historyReader([]);
  const jobNames = Array.from({ length: 25 }, (_, index) => `Deploy ${index}`);
  const result = await source.read({ deployment: { workflowId: 1, jobNames } });
  assert.ok(result.ok);
  assert.deepEqual(
    result.value.stageHistory?.policy.deployment?.jobNames,
    jobNames.toSorted((a, b) => a.localeCompare(b)),
  );
  assert.equal(source.calls.length, 1);
});
