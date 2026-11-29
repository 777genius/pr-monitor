import assert from "node:assert/strict";
import { test } from "node:test";
import { elapsedMs, projectSnapshot } from "@pr-monitor/core";
import { createGitHubReader, isGitHubReadPath, parseGitHubRemote } from "../../../src/index.js";
import { check, fixture, head, now, pull, repository } from "./fixture.js";

await test("reads list and correlated attempts/jobs without inferring merge readiness", async () => {
  const api = fixture();
  const reader = createGitHubReader({ transport: api.transport, now: () => now });
  const listed = await reader.list({ repository });
  assert.equal(listed.ok, true);
  assert.equal(listed.value.items[0]?.number, 3);
  const result = await reader.get({ pullRequest: { repository, number: 3 } });
  assert.equal(result.ok, true);
  assert.deepEqual(
    result.value.runs.map((run) => [run.id, run.attempt, run.conclusion]),
    [
      [40, 1, "failure"],
      [40, 2, "success"],
    ],
  );
  assert.deepEqual(result.value.coverage, {
    checks: "complete",
    workflows: "complete",
    jobs: "complete",
    reviews: "complete",
  });
  assert.deepEqual(projectSnapshot(result.value, now), {
    ageMs: 600000,
    ci: "passed",
    review: "pending",
    merge: "unknown",
    stale: false,
  });
  const job = result.value.runs[1]?.jobs[0];
  assert.ok(job);
  assert.equal(elapsedMs(job.createdAt, job.startedAt), 20000);
  assert.equal(elapsedMs(job.startedAt, job.completedAt), 100000);
  assert.ok(api.calls.length <= 12);
});

await test("same-name check suites preserve a queued null-timestamp check over older success", async () => {
  const api = fixture((request) =>
    request.path.includes("/check-runs")
      ? {
          status: 200,
          headers: {},
          body: {
            check_runs: [
              check,
              {
                ...check,
                id: 99,
                status: "queued",
                conclusion: null,
                started_at: null,
                completed_at: null,
              },
            ],
          },
        }
      : undefined,
  );
  const result = await createGitHubReader({ transport: api.transport, now: () => now }).get({
    pullRequest: { repository, number: 3 },
  });
  assert.ok(result.ok);
  assert.equal(result.value.checks.length, 2);
  assert.equal(projectSnapshot(result.value, now).ci, "queued");
});

await test("latest commit status supersedes old success without fabricating execution timestamps", async () => {
  const api = fixture((request) =>
    request.path.includes("/statuses")
      ? {
          status: 200,
          headers: {},
          body: [
            { id: 11, context: "external", state: "pending", created_at: now, updated_at: now },
            { id: 10, context: "external", state: "success", created_at: now, updated_at: now },
          ],
        }
      : undefined,
  );
  const result = await createGitHubReader({ transport: api.transport, now: () => now }).get({
    pullRequest: { repository, number: 3 },
  });
  assert.ok(result.ok);
  assert.equal(result.value.checks.find((item) => item.source === "status")?.id, "status-11");
  assert.equal(result.value.checks.find((item) => item.source === "status")?.startedAt, null);
  assert.equal(projectSnapshot(result.value, now).ci, "queued");
});

await test("forbidden Actions and bounded review pagination expose partial evidence", async () => {
  const api = fixture((request) => {
    if (request.path.includes("/actions/runs?")) {
      return { status: 403, headers: {}, body: { message: "secret-must-not-escape" } };
    }
    if (request.path.includes("/reviews?")) {
      return {
        status: 200,
        headers: { link: '<https://api.github.com/next>; rel="next"' },
        body: [],
      };
    }
    return;
  });
  const result = await createGitHubReader({
    transport: api.transport,
    now: () => now,
    maxPages: 1,
  }).get({ pullRequest: { repository, number: 3 } });
  assert.ok(result.ok);
  assert.equal(result.value.coverage.workflows, "unavailable");
  assert.equal(result.value.coverage.reviews, "partial");
  assert.equal(projectSnapshot(result.value, now).ci, "unknown");
  assert.equal(projectSnapshot(result.value, now).review, "unknown");
  assert.ok(!JSON.stringify(result).includes("secret-must-not-escape"));
});

await test("head changes during collection mark the old coherent snapshot stale", async () => {
  const api = fixture((request, calls) =>
    request.path.endsWith("/pulls/3") &&
    calls.filter((call) => call.path.endsWith("/pulls/3")).length > 1
      ? { status: 200, headers: {}, body: { ...pull, head: { ...pull.head, sha: "c".repeat(40) } } }
      : undefined,
  );
  const result = await createGitHubReader({ transport: api.transport, now: () => now }).get({
    pullRequest: { repository, number: 3 },
  });
  assert.ok(result.ok);
  assert.equal(result.value.pullRequest.headSha, head);
  assert.ok(result.value.issues.some((issue) => issue.code === "head_changed"));
  assert.equal(projectSnapshot(result.value, now).ci, "unknown");
});

await test("repository substitution, malformed provider data, revoked auth and thrown secrets fail safely", async () => {
  for (const response of [
    {
      status: 200,
      headers: {},
      body: {
        ...pull,
        base: { ...pull.base, repo: { name: "other", owner: { login: "example" } } },
      },
    },
    { status: 200, headers: {}, body: { ...pull, head: { sha: "invalid", ref: "feature" } } },
    { status: 401, headers: {}, body: { message: "secret-credential" } },
  ]) {
    const api = fixture(() => response);
    const result = await createGitHubReader({ transport: api.transport }).get({
      pullRequest: { repository, number: 3 },
    });
    assert.equal(result.ok, false);
    assert.ok(!JSON.stringify(result).includes("secret-credential"));
  }
  const result = await createGitHubReader({
    transport: async () => {
      throw new Error("secret-credential");
    },
  }).list({ repository });
  assert.ok(!result.ok);
  assert.equal(result.error.kind, "offline");
  assert.ok(!JSON.stringify(result).includes("secret-credential"));
});

await test("conditional reads reuse only a validated ETag body and rate limits pause subsequent calls", async () => {
  const cachedApi = fixture((request) =>
    request.path.endsWith("/pulls/3")
      ? request.headers["if-none-match"] !== undefined
        ? { status: 304, headers: {}, body: null }
        : { status: 200, headers: { etag: '"first"' }, body: pull }
      : undefined,
  );
  const cached = await createGitHubReader({ transport: cachedApi.transport, now: () => now }).get({
    pullRequest: { repository, number: 3 },
  });
  assert.ok(cached.ok);
  assert.ok(cachedApi.calls.some((call) => call.headers["if-none-match"] === '"first"'));
  const limitedApi = fixture(() => ({ status: 429, headers: { "retry-after": "60" }, body: null }));
  const reader = createGitHubReader({ transport: limitedApi.transport, now: () => now });
  const first = await reader.list({ repository });
  const second = await reader.list({ repository });
  assert.ok(!first.ok && !second.ok);
  assert.equal(first.error.kind, "rate_limited");
  assert.equal(first.error.retryAt, "2026-11-28T12:11:00.000Z");
  assert.equal(limitedApi.calls.length, 1);
});

await test("pre-aborted and invalid requests never invoke transport", async () => {
  const api = fixture();
  const reader = createGitHubReader({ transport: api.transport });
  const result = await reader.get({
    pullRequest: { repository, number: 3 },
    signal: AbortSignal.abort(),
  });
  assert.ok(!result.ok);
  assert.equal(result.error.kind, "aborted");
  assert.equal((await reader.list({ repository, page: -1 })).ok, false);
  assert.equal(api.calls.length, 0);
});

await test("HTTPS and SSH remotes normalize, while foreign hosts, credentials and traversal fail closed", () => {
  for (const remote of [
    "https://github.com/Example/Project.git",
    "git@github.com:example/project.git",
    "ssh://git@github.com/example/project.git",
  ]) {
    assert.deepEqual(parseGitHubRemote(remote), repository);
  }
  for (const remote of [
    "https://token@github.com/example/project",
    "https://github.com.evil.test/example/project",
    "git@gitlab.com:example/project.git",
    "https://github.com/example/project?token=x",
  ]) {
    assert.equal(parseGitHubRemote(remote), null);
  }
  assert.ok(parseGitHubRemote("https://github.com/example/foo..bar"));
  assert.equal(isGitHubReadPath("/repos/example/foo..bar/pulls?state=open&page=1"), true);
  for (const path of [
    "/repos/example/../pulls",
    "/repos/example/project/contents/secret",
    "/repos/example/project/pulls?token=secret",
    "/repos/example/%2e%2e/pulls",
    "/repos/example/project/pulls?page=1&page=2",
  ]) {
    assert.equal(isGitHubReadPath(path), false);
  }
});
