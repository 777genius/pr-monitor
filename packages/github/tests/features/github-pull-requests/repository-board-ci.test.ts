import assert from "node:assert/strict";
import { test } from "node:test";
import { createGitHubReader } from "../../../src/index.js";
import { fixture, pull, run } from "./fixture.js";
import {
  repository,
  windowStart,
  now,
  targetRepo,
  boardRun,
  relation,
  pr,
  ok,
  createReader,
} from "./board-fixture.js";

await test("host reader joins inventory to exact PR-head workflow attempts through the REST transport", async () => {
  const { graphql } = createReader({ open: [pr("open-3", 3, "OPEN", now)] });
  const api = fixture((request) => {
    if (request.path.includes("/actions/runs?")) {
      return ok({
        workflow_runs: [
          { ...boardRun, event: "pull_request", pull_requests: [relation(3)] },
          { ...run, id: 41, event: "push" },
          { ...boardRun, id: 42, event: "pull_request", pull_requests: [relation(7)] },
        ],
      });
    }
    return;
  });
  const reader = createGitHubReader({ transport: api.transport, graphql, now: () => now });
  assert.ok(reader.repositoryBoard);
  const result = await reader.repositoryBoard({ repository, windowStart });
  assert.ok(result.ok);
  const ci = result.value.pullRequests[0]?.ci;
  assert.ok(ci);
  assert.deepEqual(
    ci.runs.map((item) => [item.id, item.attempt]),
    [
      [40, 1],
      [40, 2],
    ],
  );
  assert.equal(ci.runs[1]?.jobsCoverage, "complete");
  assert.ok(api.calls.some((call) => call.path.includes("/attempts/1/jobs")));
  assert.ok(api.calls.some((call) => call.path.includes("/attempts/2/jobs")));
  assert.ok(api.calls.some((call) => call.path.endsWith("/pulls/3")));
  assert.ok(!api.calls.some((call) => /\/runs\/(41|42)\//.test(call.path)));
});

await test("a head change during CI enrichment withholds the old attempt evidence", async () => {
  const { graphql } = createReader({ open: [pr("open-3", 3, "OPEN", now)] });
  const api = fixture((request) => {
    if (request.path.includes("/actions/runs?")) {
      return ok({
        workflow_runs: [{ ...boardRun, event: "pull_request", pull_requests: [relation(3)] }],
      });
    }
    if (request.path.endsWith("/pulls/3")) {
      return ok({ ...pull, head: { ...pull.head, sha: "c".repeat(40) } });
    }
    return;
  });
  const reader = createGitHubReader({ transport: api.transport, graphql, now: () => now });
  assert.ok(reader.repositoryBoard);
  const result = await reader.repositoryBoard({ repository, windowStart });
  assert.ok(result.ok);
  assert.equal(result.value.pullRequests[0]?.ci, undefined);
  assert.ok(result.value.issues.some((issue) => issue.code === "head_changed"));
});

await test("bounded CI refresh rotates across open PRs and never treats retained attempts as current", async () => {
  let observedAt = Date.parse(now);
  const rows = Array.from({ length: 6 }, (_, i) => ({
    ...pr(`open-${i + 1}`, i + 1, "OPEN", now),
    headRefOid: String(i + 1).repeat(40),
  }));
  const { graphql } = createReader({ open: rows });
  const api = fixture((request) => {
    const url = new URL(request.path, "https://api.github.com");
    if (url.pathname.endsWith("/actions/runs")) {
      return ok({ workflow_runs: [] });
    }
    const number = Number(url.pathname.split("/").at(-1));
    const row = rows.find((entry) => entry.number === number);
    if (row) {
      return ok({ ...pull, number, head: { ...pull.head, sha: row.headRefOid } });
    }
    return;
  });
  const reader = createGitHubReader({
    transport: api.transport,
    graphql,
    now: () => new Date(observedAt).toISOString(),
  });
  assert.ok(reader.repositoryBoard);
  const first = await reader.repositoryBoard({ repository, windowStart });
  assert.ok(first.ok);
  assert.deepEqual(
    first.value.pullRequests.filter((item) => item.ci).map((item) => item.number),
    [1, 2, 3, 4],
  );
  observedAt += 30_000;
  const second = await reader.repositoryBoard({ repository, windowStart });
  assert.ok(second.ok);
  assert.deepEqual(
    second.value.pullRequests
      .filter((item) => item.ci !== undefined && !(item.ci.stale === true))
      .map((item) => item.number),
    [1, 2, 5, 6],
  );
  assert.deepEqual(
    second.value.pullRequests.filter((item) => item.ci?.stale === true).map((item) => item.number),
    [3, 4],
  );
  rows[2] = { ...rows[2]!, headRefOid: "f".repeat(40) };
  observedAt += 30_000;
  const third = await reader.repositoryBoard({ repository, windowStart });
  assert.ok(third.ok);
  assert.equal(third.value.pullRequests.find((item) => item.number === 3)?.ci?.stale, undefined);
});

await test("merged inventory correlates only exact default-branch push builds", async () => {
  const merged = pr("merged-3", 3, "MERGED", "2026-11-28T11:59:00Z");
  const mergeSha = merged.mergeCommit!.oid;
  const { graphql } = createReader({ closed: [merged] });
  const api = fixture((request) => {
    if (request.path.includes("/actions/runs?event=push&branch=")) {
      return ok({ workflow_runs: [] });
    }
    if (request.path.includes("/actions/runs?")) {
      return ok({
        workflow_runs: [
          {
            ...boardRun,
            head_repository: targetRepo,
            head_sha: mergeSha,
            run_attempt: 1,
            event: "push",
            head_branch: "main",
          },
          {
            ...run,
            id: 41,
            head_sha: mergeSha,
            run_attempt: 1,
            event: "push",
            head_branch: "other",
          },
          {
            ...run,
            id: 42,
            head_sha: mergeSha,
            run_attempt: 1,
            event: "pull_request",
            head_branch: "main",
          },
        ],
      });
    }
    if (request.path.endsWith("/pulls/3")) {
      return ok({
        ...pull,
        state: "closed",
        merged_at: merged.mergedAt,
        merge_commit_sha: mergeSha,
      });
    }
    return;
  });
  const reader = createGitHubReader({ transport: api.transport, graphql, now: () => now });
  assert.ok(reader.repositoryBoard);
  const result = await reader.repositoryBoard({ repository, windowStart: "2026-11-27T00:00:00Z" });
  assert.ok(result.ok);
  assert.deepEqual(
    result.value.pullRequests[0]?.ci?.runs.map((item) => item.id),
    [40],
  );
  assert.ok(api.calls.some((call) => call.path.includes(`head_sha=${mergeSha}`)));
});

await test("board collects external commit status and check-run facts alongside workflow evidence", async () => {
  const { graphql } = createReader({ open: [pr("open-3", 3, "OPEN", now)] });
  const api = fixture((request) => {
    if (request.path.includes("/actions/runs?")) {
      return ok({ workflow_runs: [] });
    }
    if (request.path.includes("/statuses?")) {
      return ok([
        {
          id: 77,
          context: "External CI",
          state: "failure",
          target_url: "https://github.com/example/project/pull/3",
          updated_at: now,
          created_at: now,
        },
      ]);
    }
    return;
  });
  const reader = createGitHubReader({ transport: api.transport, graphql, now: () => now });
  assert.ok(reader.repositoryBoard);
  const result = await reader.repositoryBoard({ repository, windowStart });
  assert.ok(result.ok);
  assert.equal(result.value.pullRequests[0]?.ci?.checksCoverage, "complete");
  assert.ok(
    result.value.pullRequests[0].ci.checks?.some(
      (check) => check.name === "External CI" && check.conclusion === "failure",
    ) === true,
  );
});

await test("a response with an unfulfilled total_count never proves complete workflow coverage", async () => {
  const { graphql } = createReader({ open: [pr("open-3", 3, "OPEN", now)] });
  const api = fixture((request) =>
    request.path.includes("/actions/runs?")
      ? ok({ total_count: 1001, workflow_runs: [] })
      : undefined,
  );
  const reader = createGitHubReader({ transport: api.transport, graphql, now: () => now });
  assert.ok(reader.repositoryBoard);
  const result = await reader.repositoryBoard({ repository, windowStart });
  assert.ok(result.ok);
  assert.equal(result.value.pullRequests[0]?.ci?.coverage, "partial");
  assert.ok(result.value.issues.some((issue) => issue.code === "truncated"));
});

await test("board revalidates fresh provider merge state before admitting ready evidence", async () => {
  const { graphql } = createReader({ open: [pr("open-3", 3, "OPEN", now)] });
  const api = fixture((request) => {
    if (request.path.includes("/actions/runs?")) {
      return ok({ workflow_runs: [] });
    }
    if (request.path.endsWith("/pulls/3")) {
      return ok({ ...pull, mergeable_state: "blocked" });
    }
    return;
  });
  const reader = createGitHubReader({ transport: api.transport, graphql, now: () => now });
  assert.ok(reader.repositoryBoard);
  const result = await reader.repositoryBoard({ repository, windowStart });
  assert.ok(result.ok);
  assert.equal(result.value.pullRequests[0]?.ci?.mergeStateConfirmed, false);
});

await test("deployment reports require both host capability and explicit request; missing optional permission is isolated", async () => {
  const merged = pr("merged-3", 3, "MERGED", "2026-11-28T11:59:00Z");
  const mergeSha = merged.mergeCommit!.oid;
  const { graphql } = createReader({ closed: [merged] });
  const api = fixture((request) => {
    if (request.path.includes("/actions/runs?")) {
      return ok({ workflow_runs: [] });
    }
    if (request.path.endsWith("/pulls/3")) {
      return ok({
        ...pull,
        state: "closed",
        merged_at: merged.mergedAt,
        merge_commit_sha: mergeSha,
      });
    }
    if (request.path.includes("/deployments?")) {
      return { status: 403, headers: {}, body: {} };
    }
    return;
  });
  const reader = createGitHubReader({
    transport: api.transport,
    graphql,
    now: () => now,
    observeDeployments: true,
  });
  assert.ok(reader.repositoryBoard);
  const request = { repository, windowStart: "2026-11-27T00:00:00Z" };
  const without = await reader.repositoryBoard(request);
  assert.ok(without.ok);
  assert.ok(!api.calls.some((call) => call.path.includes("/deployments?")));
  const withReports = await reader.repositoryBoard({ ...request, includeDeployments: true });
  assert.ok(withReports.ok);
  assert.equal(withReports.value.pullRequests[0]?.ci?.deployments?.coverage, "unavailable");
  assert.ok(
    withReports.value.issues.some(
      (issue) => issue.section === "deployments" && issue.code === "source_permission_missing",
    ),
  );
  assert.ok(!withReports.value.issues.some((issue) => issue.code === "forbidden"));
  const finalPrRead = api.calls.findLastIndex((call) => call.path.endsWith("/pulls/3"));
  const deploymentRead = api.calls.findLastIndex((call) => call.path.includes("/deployments?"));
  assert.ok(finalPrRead > deploymentRead);
  assert.equal(
    api.calls
      .slice(finalPrRead + 1)
      .every((call) => call.path.includes("/actions/runs?event=push&branch=")),
    true,
  );
  const again = await reader.repositoryBoard(request);
  assert.ok(again.ok);
  assert.equal(again.value.pullRequests[0]?.ci?.deployments, undefined);
});

await test("workflow association rejects wrong repository and incomplete explicit PR relations", async () => {
  const { graphql } = createReader({ open: [pr("open-3", 3, "OPEN", now)] });
  const api = fixture((request) => {
    if (request.path.includes("/actions/runs?")) {
      return ok({
        workflow_runs: [
          { ...boardRun, event: "pull_request", run_attempt: 1, pull_requests: [relation(3)] },
          {
            ...boardRun,
            id: 41,
            run_attempt: 1,
            event: "pull_request",
            head_repository: { id: 99, node_id: "other-fork" },
            pull_requests: [relation(3)],
          },
          {
            ...boardRun,
            id: 42,
            run_attempt: 1,
            event: "pull_request",
            repository: { id: 99, node_id: "other-base" },
            pull_requests: [relation(3)],
          },
          {
            ...boardRun,
            id: 43,
            run_attempt: 1,
            event: "pull_request",
            pull_requests: [{ number: 3 }],
          },
          {
            ...boardRun,
            id: 44,
            run_attempt: 1,
            event: "pull_request",
            pull_requests: [relation(7)],
          },
        ],
      });
    }
    return;
  });
  const reader = createGitHubReader({ transport: api.transport, graphql, now: () => now });
  assert.ok(reader.repositoryBoard);
  const result = await reader.repositoryBoard({ repository, windowStart });
  assert.ok(result.ok);
  assert.deepEqual(
    result.value.pullRequests[0]?.ci?.runs.map((item) => item.id),
    [40],
  );
  assert.equal(result.value.pullRequests[0].ci.coverage, "partial");
});
