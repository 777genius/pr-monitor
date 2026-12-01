import assert from "node:assert/strict";
import { test } from "node:test";
import { createGitHubReader, createRepositoryBoardReader } from "../../../src/index.js";
import type { GitHubGraphQLRequest } from "../../../src/index.js";
import { fixture, pull } from "./fixture.js";
import { createReader, now, ok, pr, repository, targetRepo, windowStart } from "./board-fixture.js";
import { historyRun } from "./stage-history-fixture.js";

const expectedRepositoryId = targetRepo.node_id;
const boundPull = (repositoryId: string | undefined = expectedRepositoryId) => ({
  ...pull,
  base: { ...pull.base, repo: { ...pull.base.repo, node_id: repositoryId } },
});
const identityError = {
  kind: "invalid_request",
  message: "The GitHub repository identity changed. Reconnect Pull Requests.",
  retryAt: null,
};

await test("repository identity is additive for existing readers and comes from the PR response", async () => {
  const original = await createGitHubReader({ transport: fixture().transport }).list({
    repository,
  });
  assert.ok(original.ok);
  assert.equal(original.value.items[0]?.repositoryId, undefined);
  const api = fixture((request) =>
    request.path.includes("/pulls?") ? ok([boundPull()]) : undefined,
  );
  const bound = await createGitHubReader({ transport: api.transport, expectedRepositoryId }).list({
    repository,
  });
  assert.ok(bound.ok);
  assert.equal(bound.value.items[0]?.repositoryId, expectedRepositoryId);
});

await test("a bound list rejects any missing or foreign base identity without publishing its page", async () => {
  for (const nodeId of [undefined, "foreign-repository"]) {
    const foreign = {
      ...boundPull(),
      base: { ...pull.base, repo: { ...pull.base.repo, node_id: nodeId } },
    };
    const api = fixture(() => ok([boundPull(), foreign]));
    const result = await createGitHubReader({
      transport: api.transport,
      expectedRepositoryId,
    }).list({
      repository,
    });
    assert.deepEqual(result, { ok: false, error: identityError });
    assert.equal(api.calls.length, 1);
  }
});

await test("a bound selected PR rejects missing or foreign identity before child reads", async () => {
  for (const nodeId of [undefined, "foreign-repository"]) {
    const api = fixture(() =>
      ok({ ...boundPull(), base: { ...pull.base, repo: { ...pull.base.repo, node_id: nodeId } } }),
    );
    const result = await createGitHubReader({ transport: api.transport, expectedRepositoryId }).get(
      {
        pullRequest: { repository, number: 3 },
      },
    );
    assert.deepEqual(result, { ok: false, error: identityError });
    assert.equal(api.calls.length, 1);
    assert.equal(api.calls[0]?.path.endsWith("/pulls/3"), true);
  }
});

await test("a bound selected PR requires the same repository on its final same-head response", async () => {
  for (const finalId of [expectedRepositoryId, "foreign-repository"]) {
    const api = fixture((request, calls) =>
      request.path.endsWith("/pulls/3")
        ? ok(
            boundPull(
              calls.filter((call) => call.path.endsWith("/pulls/3")).length === 1
                ? expectedRepositoryId
                : finalId,
            ),
          )
        : undefined,
    );
    const result = await createGitHubReader({
      transport: api.transport,
      expectedRepositoryId,
      now: () => now,
    }).get({ pullRequest: { repository, number: 3 } });
    assert.equal(api.calls.filter((call) => call.path.endsWith("/pulls/3")).length, 2);
    assert.ok(api.calls.some((call) => call.path.includes("/check-runs?")));
    if (finalId === expectedRepositoryId) {
      assert.ok(result.ok);
      assert.equal(result.value.pullRequest.repositoryId, expectedRepositoryId);
    } else {
      assert.deepEqual(result, { ok: false, error: identityError });
    }
  }
});

await test("bound inventory rejects foreign identity before mapping rows or reading details and REST", async () => {
  const graphCalls: GitHubGraphQLRequest[] = [];
  const api = fixture();
  const reader = createGitHubReader({
    transport: api.transport,
    expectedRepositoryId,
    graphql: async (request) => {
      graphCalls.push(request);
      return ok({ data: { repository: { id: "foreign-repository", pullRequests: null } } });
    },
    now: () => now,
  });
  const result = await reader.repositoryBoard!({ repository, windowStart, stageHistory: {} });
  assert.deepEqual(result, { ok: false, error: identityError });
  assert.deepEqual(
    graphCalls.map((call) => call.operation),
    ["repository-board-inventory"],
  );
  assert.equal(api.calls.length, 0);
});

await test("the standalone board reader fences every inventory page before details", async () => {
  const source = createReader({ open: [pr("open-3", 3, "OPEN", now)] });
  const calls: GitHubGraphQLRequest[] = [];
  const reader = createRepositoryBoardReader({
    transport: fixture().transport,
    expectedRepositoryId,
    now: () => now,
    graphql: async (request) => {
      calls.push(request);
      return calls.length === 1
        ? source.graphql(request)
        : ok({ data: { repository: { id: "replacement-with-same-name", pullRequests: null } } });
    },
  });
  const result = await reader.read({ repository, windowStart });
  assert.deepEqual(result, { ok: false, error: identityError });
  assert.deepEqual(
    calls.map((call) => call.operation),
    ["repository-board-inventory", "repository-board-inventory"],
  );
});

await test("a matching board still requires the selected REST PR's own repository identity", async () => {
  const source = createReader({ open: [pr("open-3", 3, "OPEN", now)] });
  const api = fixture((request) =>
    request.path.endsWith("/pulls/3") ? ok(boundPull("foreign-repository")) : undefined,
  );
  const reader = createGitHubReader({
    transport: api.transport,
    graphql: source.graphql,
    expectedRepositoryId,
    now: () => now,
  });
  const result = await reader.repositoryBoard!({ repository, windowStart });
  assert.deepEqual(result, { ok: false, error: identityError });
});

await test("a rejected repository replacement discards the bound reader's historical cache", async () => {
  const source = createReader();
  let currentId = expectedRepositoryId;
  let includeRun = true;
  const historical = historyRun(71);
  const api = fixture((request) => {
    const path = new URL(request.path, "https://api.github.com").pathname;
    if (path.endsWith("/actions/runs")) {
      return ok({ total_count: includeRun ? 1 : 0, workflow_runs: includeRun ? [historical] : [] });
    }
    if (path.endsWith("/attempts/1")) {
      return ok(historical);
    }
    if (path.endsWith("/jobs")) {
      return ok({
        total_count: 1,
        jobs: [
          {
            id: 710,
            name: "Tests",
            status: "completed",
            conclusion: "success",
            created_at: historical.run_started_at,
            started_at: historical.run_started_at,
            completed_at: "2026-11-29T08:11:00Z",
          },
        ],
      });
    }
    return;
  });
  const reader = createGitHubReader({
    transport: api.transport,
    expectedRepositoryId,
    now: () => now,
    graphql: (request) =>
      currentId === expectedRepositoryId
        ? source.graphql(request)
        : Promise.resolve(ok({ data: { repository: { id: currentId } } })),
  });
  const read = () => reader.repositoryBoard!({ repository, windowStart, stageHistory: {} });
  const first = await read();
  assert.ok(first.ok);
  assert.deepEqual(
    first.value.stageHistory?.runs.map((run) => run.id),
    [71],
  );
  const callsBeforeMismatch = api.calls.length;
  currentId = "replacement-with-same-name";
  assert.deepEqual(await read(), { ok: false, error: identityError });
  assert.equal(api.calls.length, callsBeforeMismatch);
  currentId = expectedRepositoryId;
  includeRun = false;
  const returned = await read();
  assert.ok(returned.ok);
  assert.deepEqual(returned.value.stageHistory?.runs, []);
  assert.ok(api.calls.length > callsBeforeMismatch);
});

await test("invalid configured identity fails before provider reads", async () => {
  const api = fixture();
  const reader = createGitHubReader({ transport: api.transport, expectedRepositoryId: "" });
  assert.deepEqual(await reader.list({ repository }), { ok: false, error: identityError });
  assert.deepEqual(await reader.get({ pullRequest: { repository, number: 3 } }), {
    ok: false,
    error: identityError,
  });
  assert.equal(api.calls.length, 0);
});
