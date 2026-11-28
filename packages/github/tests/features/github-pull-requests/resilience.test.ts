import assert from "node:assert/strict";
import { test } from "node:test";
import { createGitHubReader, type GitHubResponse } from "../../../src/index.js";
import { fixture, head, now, pull, repository, run } from "./fixture.js";

await test("maximum expansion preserves observations and reserves the final head read", async () => {
  const api = fixture((request, calls) => {
    const path = new URL(request.path, "https://api.github.com").pathname;
    if (
      path.endsWith("/pulls/3") &&
      calls.filter((item) => item.path.endsWith("/pulls/3")).length > 1
    ) {
      return {
        status: 200,
        headers: {},
        body: { ...pull, head: { ...pull.head, sha: "b".repeat(40) } },
      };
    }
    if (path.endsWith("/actions/runs")) {
      return {
        status: 200,
        headers: {},
        body: {
          workflow_runs: Array.from({ length: 10 }, (_, index) => ({
            ...run,
            id: 40 + index,
            run_attempt: 3,
          })),
        },
      };
    }
    const attempt = /\/runs\/(\d+)\/attempts\/(\d+)$/.exec(path);
    if (attempt) {
      return {
        status: 200,
        headers: {},
        body: { ...run, id: Number(attempt[1]), run_attempt: Number(attempt[2]) },
      };
    }
    if (path.endsWith("/jobs")) {
      return {
        status: 200,
        headers: { link: '<https://api.github.com/next>; rel="next"' },
        body: { jobs: [] },
      };
    }
    return;
  });
  const result = await createGitHubReader({
    transport: api.transport,
    now: () => now,
    maxPages: 10,
    maxRuns: 10,
    maxAttempts: 3,
  }).get({ pullRequest: { repository, number: 3 } });
  assert.ok(result.ok);
  assert.equal(api.calls.length, 100);
  assert.equal(api.calls.at(-1)?.path, "/repos/example/project/pulls/3");
  assert.equal(result.value.pullRequest.headSha, head);
  assert.equal(result.value.checks.length, 1);
  assert.equal(result.value.runs.filter((item) => item.attempt === 3).length, 10);
  assert.ok(result.value.issues.some((issue) => issue.code === "truncated"));
  assert.ok(result.value.issues.some((issue) => issue.code === "head_changed"));
});

await test("concurrent limits cannot shorten cooldown and relative delays begin at receipt", async () => {
  let clock = "2026-11-28T12:00:00Z";
  const first = Promise.withResolvers<GitHubResponse>();
  const second = Promise.withResolvers<GitHubResponse>();
  let calls = 0;
  const reader = createGitHubReader({
    now: () => clock,
    transport: async () => {
      calls++;
      return calls === 1 ? first.promise : second.promise;
    },
  });
  const firstRead = reader.list({ repository });
  const secondRead = reader.list({ repository });
  assert.equal(calls, 2);
  clock = "2026-11-28T12:00:15Z";
  first.resolve({ status: 429, headers: { "retry-after": "120" }, body: null });
  const later = await firstRead;
  assert.ok(!later.ok);
  assert.equal(later.error.retryAt, "2026-11-28T12:02:15.000Z");
  second.resolve({
    status: 403,
    headers: {
      "x-ratelimit-remaining": "0",
      "x-ratelimit-reset": String(Date.parse("2026-11-28T12:01:00Z") / 1000),
    },
    body: null,
  });
  const earlier = await secondRead;
  assert.ok(!earlier.ok);
  assert.equal(earlier.error.retryAt, later.error.retryAt);
  clock = "2026-11-28T12:01:01Z";
  const waiting = await reader.list({ repository });
  assert.ok(!waiting.ok);
  assert.equal(waiting.error.retryAt, later.error.retryAt);
  assert.equal(calls, 2);
});

await test("fallback cooldown also starts after a slow response", async () => {
  let clock = "2026-11-28T12:00:00Z";
  const reader = createGitHubReader({
    now: () => clock,
    transport: async () => {
      clock = "2026-11-28T12:00:15Z";
      return { status: 429, headers: {}, body: null };
    },
  });
  const result = await reader.list({ repository });
  assert.ok(!result.ok);
  assert.equal(result.error.retryAt, "2026-11-28T12:01:15.000Z");
});

await test("provider dates reject calendar overflow while retaining valid leap days", async () => {
  for (const [date, accepted] of [
    ["2026-02-30T12:00:00Z", false],
    ["2026-02-29T12:00:00Z", false],
    ["2100-02-29T12:00:00Z", false],
    ["2026-04-31T12:00:00Z", false],
    ["2028-02-29T12:00:00+02:00", true],
    ["2000-02-29T12:00:00Z", true],
  ] as const) {
    const api = fixture(() => ({
      status: 200,
      headers: {},
      body: [{ ...pull, created_at: date }],
    }));
    const result = await createGitHubReader({ transport: api.transport, now: () => now }).list({
      repository,
    });
    assert.equal(result.ok, accepted, date);
    if (!result.ok) {
      assert.equal(result.error.kind, "invalid_response");
    }
  }
});

await test("limited attempt history reports incomplete expansion", async () => {
  const api = fixture((request) =>
    request.path.includes("/actions/runs?")
      ? { status: 200, headers: {}, body: { workflow_runs: [{ ...run, run_attempt: 5 }] } }
      : request.path.endsWith("/attempts/4")
        ? { status: 200, headers: {}, body: { ...run, run_attempt: 4 } }
        : undefined,
  );
  const result = await createGitHubReader({
    transport: api.transport,
    now: () => now,
    maxAttempts: 2,
  }).get({ pullRequest: { repository, number: 3 } });
  assert.ok(result.ok);
  assert.deepEqual(
    result.value.runs.map((item) => item.attempt),
    [4, 5],
  );
  assert.equal(result.value.coverage.jobs, "partial");
  assert.ok(
    result.value.issues.some(
      (issue) => issue.section === "workflows" && issue.code === "truncated",
    ),
  );
});
