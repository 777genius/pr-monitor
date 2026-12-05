import assert from "node:assert/strict";
import { test } from "node:test";
import { readMergeDeployments } from "../../../src/features/github-pull-requests/adapters/deployment-evidence.js";
import { isGitHubReadPath } from "../../../src/index.js";
import { readPages } from "../../../src/features/github-pull-requests/adapters/pagination.js";

const prefix = "/repos/example/project";
const commit = "a".repeat(40);
const mergedAt = "2026-11-30T10:00:00Z";
const later = "2026-11-30T11:00:00Z";
const deployment = { id: 42, sha: commit, environment: "staging", created_at: later };

await test("deployment status reads are bounded and preserve inactive and successful reports", async () => {
  const calls: string[] = [];
  const result = await readMergeDeployments(prefix, commit, mergedAt, {
    maxPages: 1,
    read: async (path) => {
      calls.push(path);
      assert.ok(isGitHubReadPath(path));
      return {
        status: 200,
        headers: {},
        body: path.includes("/statuses?")
          ? [
              { id: 1, state: "success", created_at: later },
              { id: 2, state: "inactive", created_at: later },
            ]
          : [deployment, { ...deployment, id: 43, created_at: "2026-11-30T09:00:00Z" }],
      };
    },
  });
  assert.equal(result.coverage, "complete");
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0]?.environment, "staging");
  assert.deepEqual(
    result.items[0].statuses.map((item) => item.state),
    ["inactive", "success"],
  );
  assert.equal(calls.length, 2);
});

await test("wrong-commit deployment evidence is unavailable", async () => {
  const result = await readMergeDeployments(prefix, commit, mergedAt, {
    maxPages: 1,
    read: async () => ({
      status: 200,
      headers: {},
      body: [{ ...deployment, sha: "b".repeat(40) }],
    }),
  });
  assert.equal(result.coverage, "unavailable");
  assert.deepEqual(result.items, []);
});

await test("deployment endpoint rejects unpinned or arbitrary paths", () => {
  assert.equal(isGitHubReadPath(prefix + "/deployments"), false);
  assert.equal(isGitHubReadPath(prefix + "/deployments?sha=main&per_page=100&page=1"), false);
  assert.equal(isGitHubReadPath(prefix + "/deployments/42/statuses?per_page=100&page=1"), true);
  assert.equal(isGitHubReadPath(prefix + "/deployments/42?per_page=100&page=1"), false);
});

await test("repeated provider pages cannot inflate counts or prove complete coverage", async () => {
  const values = Array.from({ length: 100 }, (_, i) => ({ id: i + 1 }));
  let calls = 0;
  const result = await readPages(
    { section: "jobs", path: prefix + "/test", key: "jobs", map: (value) => value },
    {
      maxPages: 10,
      read: async () => {
        calls++;
        return { status: 200, headers: {}, body: { total_count: 200, jobs: values } };
      },
    },
  );
  assert.equal(calls, 2);
  assert.equal(result.items.length, 100);
  assert.equal(result.coverage, "partial");
});
