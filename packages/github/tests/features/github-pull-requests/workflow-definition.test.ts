import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseWorkflowJobs,
  readPushDefinition,
} from "../../../src/features/github-pull-requests/adapters/workflow-definition.js";
import { isGitHubReadPath } from "../../../src/index.js";
import type { WorkflowRun } from "@pr-monitor/core";

await test("declaration parser preserves diamond, matrix and reusable job groups", () => {
  const jobs = parseWorkflowJobs(
    "jobs:\n  build: {}\n  test:\n    name: Tests\n    needs: build\n    strategy: {matrix: {os: [linux, windows]}}\n  lint:\n    needs: build\n    if: github.event_name == 'push'\n  final:\n    needs: [test, lint]\n    uses: ./.github/workflows/reusable.yml\n",
  );
  assert.deepEqual(
    jobs.map((job) => [job.id, job.needs]),
    [
      ["build", []],
      ["test", ["build"]],
      ["lint", ["build"]],
      ["final", ["test", "lint"]],
    ],
  );
  assert.deepEqual(jobs[1]?.bases, ["Tests", "test"]);
  assert.equal(jobs[2]?.gated, true);
  assert.equal(jobs[3]?.reusable, true);
});

await test("rejects duplicate, cyclic, missing or aliased declarations", () => {
  for (const source of [
    "jobs: {build: {}, build: {}}",
    "jobs: {a: {needs: b}, b: {needs: a}}",
    "jobs: {a: {needs: missing}}",
    "jobs: {a: &job {}, b: *job}",
  ]) {
    assert.throws(() => parseWorkflowJobs(source));
  }
});

await test("workflow content allowlist requires a pinned revision and a single workflow file", () => {
  const prefix = "/repos/example/project/contents/";
  const ref = "a".repeat(40);
  assert.ok(isGitHubReadPath(prefix + ".github/workflows/ci.yml?ref=" + ref));
  for (const suffix of [
    ".github/workflows/ci.yml",
    ".github/workflows/ci.yml?ref=main",
    ".github/workflows/ci.yml?ref=" + ref + "&page=1",
    "src/secret.ts?ref=" + ref,
    ".github/workflows/../config.yml?ref=" + ref,
  ]) {
    assert.equal(isGitHubReadPath(prefix + suffix), false);
  }
});

await test("only a push execution may load the pinned workflow definition", async () => {
  const headSha = "a".repeat(40);
  const run: WorkflowRun = {
    id: 1,
    workflowId: 2,
    event: "push",
    definitionPath: ".github/workflows/ci.yml",
    headSha,
    attempt: 1,
    status: "completed",
    conclusion: "success",
    name: "CI",
    createdAt: "2026-11-30T10:00:00Z",
    startedAt: null,
    updatedAt: "2026-11-30T10:10:00Z",
    url: "",
    jobs: [],
  };
  let calls = 0;
  const source = "jobs: {build: {}}";
  const read = async (path: string) => {
    calls++;
    assert.equal(path, "/repos/example/project/contents/.github/workflows/ci.yml?ref=" + headSha);
    return {
      status: 200,
      headers: {},
      body: {
        type: "file",
        path: run.definitionPath,
        encoding: "base64",
        content: btoa(source),
        size: source.length,
        sha: "b".repeat(40),
      },
    };
  };
  assert.equal(
    await readPushDefinition("/repos/example/project", { ...run, event: "pull_request" }, read),
    undefined,
  );
  assert.equal(calls, 0);
  assert.equal((await readPushDefinition("/repos/example/project", run, read))?.commitSha, headSha);
  assert.equal(calls, 1);
});
