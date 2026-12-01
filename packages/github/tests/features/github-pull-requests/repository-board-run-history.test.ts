import assert from "node:assert/strict";
import { test } from "node:test";
import { projectRepositoryBoardToInflight } from "@pr-monitor/core";
import { createGitHubReader } from "../../../src/index.js";
import { fixture, pull } from "./fixture.js";
import {
  repository,
  windowStart,
  now,
  targetRepo,
  headRepo,
  boardRun,
  relation,
  pr,
  ok,
  createReader,
  details,
} from "./board-fixture.js";

function observedJobs(
  state: {
    currentStatus: string;
    currentConclusion: string | null;
    startedAt: string;
    completedAt: string;
  },
  queued: boolean,
) {
  return ok({
    total_count: 1,
    jobs: [
      {
        id: queued ? 901 : 401,
        name: queued ? "Merge group" : "Checks",
        status: queued ? "completed" : state.currentStatus,
        conclusion: queued ? "failure" : state.currentConclusion,
        created_at: state.startedAt,
        started_at: state.startedAt,
        completed_at: queued || state.currentStatus === "completed" ? state.completedAt : null,
        html_url: null,
      },
    ],
  });
}

function finishDuringRead(state: {
  clock: number;
  completeDuringRead: boolean;
  completedAt: string;
}) {
  if (state.completeDuringRead) {
    state.clock += 1_000;
    state.completedAt = new Date(state.clock).toISOString();
    state.completeDuringRead = false;
  }
}

function scenario() {
  const rows = [pr("open-3", 3, "OPEN", now)];
  const state = {
    head: "a".repeat(40),
    clock: Date.parse(now),
    currentStatus: "completed",
    currentConclusion: "success" as string | null,
    startedAt: "2026-11-30T10:01:00Z",
    completedAt: "2026-11-30T10:05:00Z",
    completeDuringRead: false,
    queue: null as null | {
      id: string;
      position: number;
      state: string;
      estimatedTimeToMerge: number;
      enqueuedAt: string;
      headCommit: { oid: string; repository: { id: string } };
    },
    wrongQueueRepo: false,
    finalHead: null as string | null,
  };
  const inventory = createReader({ open: rows });
  const graphql: typeof inventory.graphql = async (request) => {
    rows[0] = { ...rows[0]!, headRefOid: state.head };
    if (request.operation !== "repository-board-details") {
      return inventory.graphql(request);
    }
    return ok({
      data: {
        nodes: (request.variables.ids as string[]).map((id) => ({
          ...(details(id) as Record<string, unknown>),
          mergeQueueEntry: state.queue,
          reviewThreads: { totalCount: 0, pageInfo: { hasNextPage: false }, nodes: [] },
        })),
      },
    });
  };
  const api = fixture((request) => {
    const url = new URL(request.path, "https://api.github.com");
    if (url.pathname.endsWith("/actions/runs")) {
      finishDuringRead(state);
      const queued = url.searchParams.get("head_sha") === state.queue?.headCommit.oid;
      return ok({
        total_count: 1,
        workflow_runs: [
          {
            ...boardRun,
            id: queued ? 90 : state.head === "a".repeat(40) ? 40 : 41,
            head_sha: queued ? state.queue!.headCommit.oid : state.head,
            run_attempt: 1,
            event: queued ? "merge_group" : "pull_request",
            head_repository: queued ? (state.wrongQueueRepo ? headRepo : targetRepo) : headRepo,
            pull_requests: queued
              ? []
              : [{ ...relation(3), head: { sha: state.head, repo: { id: headRepo.id } } }],
            status: queued ? "completed" : state.currentStatus,
            conclusion: queued ? "failure" : state.currentConclusion,
            created_at: new Date(Date.parse(state.startedAt) - 60_000).toISOString(),
            run_started_at: state.startedAt,
            updated_at: new Date(state.clock).toISOString(),
          },
        ],
      });
    }
    if (url.pathname.endsWith("/jobs")) {
      return observedJobs(state, url.pathname.includes("/runs/90/"));
    }
    if (url.pathname.endsWith("/check-runs")) {
      return ok({ total_count: 0, check_runs: [] });
    }
    if (url.pathname.endsWith("/pulls/3")) {
      return ok({ ...pull, head: { ...pull.head, sha: state.finalHead ?? state.head } });
    }
    return;
  });
  const reader = createGitHubReader({
    transport: api.transport,
    graphql,
    now: () => new Date(state.clock).toISOString(),
  });
  const read = async () => {
    state.clock += 30_000;
    const result = await reader.repositoryBoard!({ repository, windowStart });
    assert.ok(result.ok);
    return {
      board: result.value,
      item: result.value.pullRequests[0]!,
      view: projectRepositoryBoardToInflight(result.value).prs[0]!,
    };
  };
  return { state, api, read };
}

function queueEntry(head = "c".repeat(40)) {
  return {
    id: `entry-${head}`,
    position: 2,
    state: "UNMERGEABLE",
    estimatedTimeToMerge: 240,
    enqueuedAt: "2026-11-30T09:59:00Z",
    headCommit: { oid: head, repository: { id: targetRepo.node_id } },
  };
}

await test("a verified completed old head remains history after a push and never makes the new head green", async () => {
  const f = scenario();
  await f.read();
  f.state.head = "b".repeat(40);
  f.state.currentStatus = "in_progress";
  f.state.currentConclusion = null;
  const next = await f.read();
  assert.equal(next.item.ci?.historyCoverage, "partial");
  assert.deepEqual(
    next.item.ci.history?.map((item) => item.run.headSha),
    ["a".repeat(40)],
  );
  assert.equal(
    next.view.spans.filter((span) => span.kind === "checks" && span.current === false).length,
    1,
  );
  assert.equal(
    next.view.spans.filter(
      (span) => span.kind === "checks" && span.current === true && span.outcome === "running",
    ).length,
    1,
  );
  assert.ok(!next.view.needsYou.includes("ready-to-merge"));
});

await test("merge-group runs require the exact provider queue commit and retain their actual completed interval after ejection", async () => {
  const f = scenario();
  f.state.queue = queueEntry();
  const queued = await f.read();
  assert.deepEqual(
    queued.item.ci?.queue?.runs.map((run) => run.id),
    [90],
  );
  assert.ok(
    queued.view.spans.some(
      (span) => span.kind === "queue" && span.current === true && span.outcome === "failure",
    ),
  );
  assert.ok(f.api.calls.some((call) => call.path.includes(`head_sha=${"c".repeat(40)}`)));
  f.state.queue = null;
  const ejected = await f.read();
  assert.equal(ejected.item.ci?.queue, undefined);
  assert.ok(ejected.view.spans.some((span) => span.kind === "queue" && span.current === false));
  f.state.queue = queueEntry("d".repeat(40));
  const requeued = await f.read();
  assert.equal(requeued.item.ci?.queue?.headSha, "d".repeat(40));
  assert.equal(requeued.view.spans.filter((span) => span.kind === "queue").length, 2);
});

await test("wrong-repository queue commits and runs cannot fabricate merge-group membership", async () => {
  const f = scenario();
  f.state.queue = {
    ...queueEntry(),
    headCommit: { oid: "c".repeat(40), repository: { id: "foreign" } },
  };
  assert.equal((await f.read()).item.ci?.queue, undefined);
  assert.ok(!f.api.calls.some((call) => call.path.includes(`head_sha=${"c".repeat(40)}`)));
  f.state.queue = queueEntry();
  f.state.wrongQueueRepo = true;
  const invalid = await f.read();
  assert.deepEqual(invalid.item.ci?.queue?.runs, []);
  assert.equal(invalid.item.ci.queue.coverage, "partial");
  assert.ok(!invalid.view.spans.some((span) => span.kind === "queue"));
});

await test("head changes during queue enrichment withhold both the queue and newly observed history", async () => {
  const f = scenario();
  f.state.queue = queueEntry();
  f.state.finalHead = "e".repeat(40);
  const changed = await f.read();
  assert.equal(changed.item.ci, undefined);
  assert.ok(changed.board.issues.some((issue) => issue.code === "head_changed"));
});

await test("a run that finishes during a refresh is retained at the final observation clock", async () => {
  const f = scenario();
  f.state.completeDuringRead = true;
  const completed = await f.read();
  assert.equal(completed.board.generatedAt, new Date(f.state.clock).toISOString());
  assert.equal(completed.item.ci?.history?.length, 1);
  assert.equal(completed.item.ci.history[0]?.run.jobs[0]?.completedAt, f.state.completedAt);
  f.state.head = "b".repeat(40);
  f.state.currentStatus = "in_progress";
  f.state.currentConclusion = null;
  const pushed = await f.read();
  assert.deepEqual(
    pushed.item.ci?.history?.map((item) => item.run.headSha),
    ["a".repeat(40)],
  );
  assert.ok(pushed.view.spans.some((span) => span.kind === "checks" && span.current === false));
});

await test("fresh run metadata does not retain an execution completed before the history window", async () => {
  const f = scenario();
  f.state.startedAt = "2026-11-28T10:01:00Z";
  f.state.completedAt = "2026-11-28T10:05:00Z";
  const old = await f.read();
  assert.equal(old.item.ci?.runs[0]?.updatedAt, new Date(f.state.clock).toISOString());
  assert.equal(old.item.ci.history?.length ?? 0, 0);
});
