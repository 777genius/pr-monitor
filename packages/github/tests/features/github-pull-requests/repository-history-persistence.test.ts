import assert from "node:assert/strict";
import { test } from "node:test";
import { createGitHubReader } from "../../../src/index.js";
import { projectRepositoryBoardToInflight } from "@pr-monitor/core";
import {
  reconciliationScenario,
  oldHead,
  newHead,
  reconciledRequests,
} from "./board-ci-reconciliation-fixture.js";
import { repository, windowStart } from "./board-fixture.js";
import { memoryHistory, seededHistory } from "./history-persistence-fixture.js";

await test("a second reader restores terminal timings after fresh inventory while Actions are unavailable", async () => {
  const { source, memory, store, first } = await seededHistory();
  const original = first.item.ci!.history![0]!;
  const serialized = JSON.stringify(memory.value);
  for (const forbidden of [
    "PR 3",
    "Please handle",
    '"url"',
    '"status"',
    '"queue"',
    '"title"',
    '"body"',
  ]) {
    assert.ok(!serialized.includes(forbidden));
  }
  source.state.actionsStatus = 503;
  source.inventoryCalls.length = 0;
  source.restart({ history: store });
  const restored = await source.board();
  assert.equal(memory.loads.length, 2);
  assert.equal(restored.item.ci?.historyCoverage, "partial");
  assert.equal(restored.item.ci.stale, true);
  assert.equal(restored.item.ci.coverage, "partial");
  assert.equal(restored.item.ci.mergeStateConfirmed, false);
  assert.deepEqual(restored.item.ci.checks, []);
  const run = restored.item.ci.history![0]!.run;
  assert.deepEqual([run.id, run.workflowId, run.attempt, run.headSha], [40, 140, 1, oldHead]);
  assert.equal(run.name, original.run.name);
  assert.equal(run.createdAt, original.run.createdAt);
  assert.equal(run.startedAt, original.run.startedAt);
  assert.equal(run.jobs[0]?.completedAt, original.run.jobs[0]?.completedAt);
  assert.equal(run.jobs[0]?.url, "https://github.com/example/project/actions/runs/40/job/1040");
  assert.ok(
    restored.view.spans.some((span) => span.current === false && span.outcome === "success"),
  );
  assert.ok(!restored.view.spans.some((span) => span.current === true));
  assert.ok(!restored.view.needsYou.includes("ready-to-merge"));
  source.state.actionsStatus = 200;
  const recovered = await source.board();
  assert.equal(recovered.item.ci?.stale, undefined);
  assert.equal(recovered.item.ci?.history?.length, 1);
});

await test("changed head retains old completion only as history; changed source policy rejects it", async () => {
  const { source, store, memory } = await seededHistory();
  source.push();
  source.state.actionsStatus = 503;
  source.restart({ history: store });
  const changed = await source.board();
  assert.equal(changed.item.headSha, newHead);
  assert.equal(changed.item.ci?.runs.length, 0);
  assert.equal(changed.item.ci.history?.[0]?.targetSha, oldHead);
  assert.ok(!changed.view.spans.some((span) => span.current === true));
  const saved = memory.value;
  source.restart({ history: store, maxAttempts: 1 });
  const otherPolicy = await source.board();
  assert.equal(otherPolicy.item.ci?.history?.length ?? 0, 0);
  assert.ok(
    otherPolicy.board.issues.some((issue) => issue.message.includes("continuity is partial")),
  );
  assert.notEqual(memory.value?.policyKey, saved?.policyKey);
});

await test("pending run identities restore no running claims and are reconciled from fresh exact attempts", async () => {
  const source = reconciliationScenario();
  const memory = memoryHistory();
  source.restart({ history: memory.store });
  await source.board();
  assert.equal(memory.value?.pending?.length, 1);
  assert.equal(memory.value.terminal.length, 0);
  const pending = JSON.stringify(memory.value.pending);
  assert.ok(
    !pending.includes('"status"') &&
      !pending.includes('"jobs"') &&
      !pending.includes('"conclusion"'),
  );
  source.push();
  source.completeOld();
  source.restart({ history: memory.store });
  const result = await source.board();
  assert.equal(result.item.ci?.history?.[0]?.run.conclusion, "cancelled");
  assert.equal(result.item.ci.history[0].run.id, 40);
  assert.ok(reconciledRequests(source).length > 0);
  assert.ok(
    result.view.spans.some((span) => span.current === false && span.outcome === "cancelled"),
  );
  assert.ok(
    !result.view.spans.some((span) => span.current === false && span.outcome === "running"),
  );
});

await test("version-one missing optional fields migrate without inventing observation freshness", async () => {
  const { source, memory, store } = await seededHistory();
  const value = structuredClone(memory.value!);
  const { pending: _pending, stageHistory: _stage, ...older } = value;
  const {
    observedAt: _observedAt,
    name: _name,
    ...run
  } = { ...older.terminal[0]!.run, observedAt: older.terminal[0]!.observedAt };
  const { observedAt: _removed, ...terminal } = older.terminal[0]!;
  memory.value = { ...older, terminal: [{ ...terminal, run }] };
  source.state.actionsStatus = 503;
  source.restart({ history: store });
  const result = await source.board();
  assert.equal(result.item.ci?.historyCoverage, "partial");
  assert.equal(result.item.ci.history?.[0]?.run.id, 40);
  assert.equal(result.item.ci.runs.length, 0);
  assert.equal(result.item.ci.stale, undefined);
});

await test("an immutable repository replacement cannot admit the old repository's checkpoint", async () => {
  const { source, memory, store } = await seededHistory();
  source.state.actionsStatus = 503;
  source.restart({
    history: store,
    graphql: async (request) => {
      const result = await source.graphql(request);
      if (request.operation === "repository-board-inventory") {
        const body = structuredClone(result.body) as { data: { repository: { id: string } } };
        body.data.repository.id = "replacement-repository";
        return { ...result, body };
      }
      return result;
    },
  });
  const result = await source.board();
  assert.equal(memory.loads.at(-1)?.repositoryId, "replacement-repository");
  assert.equal(result.item.ci?.history?.length ?? 0, 0);
});

await test("repository rename preserves immutable history and rebuilds exact job links under its verified name", async () => {
  const { source, store, first } = await seededHistory();
  source.state.actionsStatus = 503;
  const renamed = { ...repository, repo: "renamed" };
  const reader = createGitHubReader({
    history: store,
    graphql: source.graphql,
    now: () => new Date(source.state.clock).toISOString(),
    transport: async (request) => {
      const result = await source.api.transport(request);
      if (request.path.endsWith("/pulls/3")) {
        const body = structuredClone(result.body) as { base: { repo: { name: string } } };
        body.base.repo.name = renamed.repo;
        return { ...result, body };
      }
      return result;
    },
  });
  const result = await reader.repositoryBoard!({ repository: renamed, windowStart });
  assert.ok(result.ok);
  const run = result.value.pullRequests[0]?.ci?.history?.[0]?.run;
  assert.equal(run?.name, first.item.ci?.history?.[0]?.run.name);
  assert.equal(run?.jobs[0]?.url, "https://github.com/example/renamed/actions/runs/40/job/1040");
});

await test("failed inventory never loads history, and an aborted load never stages it", async () => {
  const { source, memory } = await seededHistory();
  const loads = memory.loads.length;
  source.restart({
    history: memory.store,
    graphql: async () => ({ status: 401, headers: {}, body: {} }),
  });
  assert.equal((await source.read()).ok, false);
  assert.equal(memory.loads.length, loads);
  const controller = new AbortController();
  let release!: () => void;
  let entered!: () => void;
  const began = new Promise<void>((resolve) => {
    entered = resolve;
  });
  let staged = false;
  const reader = createGitHubReader({
    transport: source.api.transport,
    graphql: source.graphql,
    now: () => new Date(source.state.clock).toISOString(),
    history: {
      async load(_scope, signal) {
        assert.equal(signal, controller.signal);
        entered();
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return memory.value;
      },
      async stage() {
        staged = true;
      },
    },
  });
  const pending = reader.repositoryBoard!({ repository, windowStart, signal: controller.signal });
  await began;
  controller.abort();
  release();
  const result = await pending;
  assert.equal(result.ok, false);
  assert.equal(result.error.kind, "aborted");
  assert.equal(staged, false);
});

await test("storage failure is an explicit safe history issue without discarding fresh CI", async () => {
  const source = reconciliationScenario();
  source.restart({
    history: {
      async load() {
        throw new Error("private-storage-detail");
      },
      async stage() {
        throw new Error("private-storage-detail");
      },
    },
  });
  const result = await source.board();
  assert.equal(result.item.ci?.runs[0]?.id, 40);
  assert.ok(result.board.issues.some((issue) => issue.message.includes("continuity is partial")));
  assert.ok(!JSON.stringify(result.board).includes("private-storage-detail"));
  assert.notEqual(projectRepositoryBoardToInflight(result.board).sources.githubError, null);
});

await test("repeated outages never renew terminal observation freshness", async () => {
  const { source, memory, store } = await seededHistory();
  const original = memory.value!.terminal[0]!;
  source.state.actionsStatus = 503;
  source.restart({ history: store });
  await source.board();
  assert.equal(memory.value?.terminal[0]?.observedAt, original.observedAt);
  source.state.clock += 10 * 60_000;
  source.restart({ history: store });
  const expiredObservation = await source.board();
  assert.equal(expiredObservation.item.ci?.runs.length, 0);
  const run = expiredObservation.item.ci.history![0]!.run;
  assert.equal(run.updatedAt, original.run.updatedAt);
  assert.equal(run.jobs[0]?.completedAt, original.run.jobs[0]?.completedAt);
  assert.equal(memory.value?.terminal[0]?.observedAt, undefined);
});
