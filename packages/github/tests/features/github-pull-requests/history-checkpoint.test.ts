import assert from "node:assert/strict";
import { test } from "node:test";
import {
  GITHUB_HISTORY_MAX_BYTES,
  GITHUB_HISTORY_MAX_POLICY_KEY_LENGTH,
  parseGitHubHistoryCheckpoint,
} from "../../../src/index.js";
import { newHead } from "./board-ci-reconciliation-fixture.js";
import { memoryHistory, seededHistory } from "./history-persistence-fixture.js";
import { historyReader } from "./stage-history-fixture.js";

await test("checkpoint admission rejects corrupt, future, foreign, oversized and expired facts", async () => {
  const { memory, source } = await seededHistory();
  const value = memory.value!;
  const at = new Date(source.state.clock).toISOString();
  const scope = { repositoryId: value.repositoryId, policyKey: value.policyKey };
  assert.ok(parseGitHubHistoryCheckpoint(value, scope, at));
  const terminal = value.terminal[0]!;
  for (const invalid of [
    { ...value, version: 2 },
    { ...value, repositoryId: "replacement-repository" },
    { ...value, policyKey: "different-policy" },
    { ...value, savedAt: "2099-01-01T00:00:00Z" },
    { ...value, title: "private text must never be admitted" },
    { ...value, terminal: Array(129).fill(terminal) },
    { ...value, terminal: [{ ...terminal, targetSha: newHead }] },
    { ...value, terminal: [{ ...terminal, run: { ...terminal.run, id: -1 } }] },
    {
      ...value,
      terminal: [
        {
          ...terminal,
          run: {
            ...terminal.run,
            jobs: [{ ...terminal.run.jobs[0], completedAt: "2099-01-01T00:00:00Z" }],
          },
        },
      ],
    },
    { ...value, policyKey: "x".repeat(GITHUB_HISTORY_MAX_BYTES + 1) },
    {
      ...value,
      terminal: [{ ...terminal, run: { ...terminal.run, raw: { token: "PRIVATE-SENTINEL" } } }],
    },
  ]) {
    assert.equal(parseGitHubHistoryCheckpoint(invalid, scope, at), null);
  }
  assert.equal(
    parseGitHubHistoryCheckpoint(
      value,
      scope,
      new Date(source.state.clock + 8 * 24 * 60 * 60_000).toISOString(),
    ),
    null,
  );
  const aged = parseGitHubHistoryCheckpoint(
    value,
    scope,
    new Date(source.state.clock + 31 * 60 * 60_000).toISOString(),
  );
  assert.ok(aged);
  assert.equal(aged.terminal.length, 0);
});

await test("sparse timing arrays and invalid dates fail admission", async () => {
  const { memory, source } = await seededHistory();
  const value = memory.value!;
  const at = new Date(source.state.clock).toISOString();
  const scope = { repositoryId: value.repositoryId, policyKey: value.policyKey };
  const terminal = value.terminal[0]!;
  const sparse: unknown[] = [];
  sparse.length = 1;
  for (const jobs of [sparse, [{ ...terminal.run.jobs[0], completedAt: "2026-11-31T00:00:00Z" }]]) {
    assert.equal(
      parseGitHubHistoryCheckpoint(
        { ...value, terminal: [{ ...terminal, run: { ...terminal.run, jobs } }] },
        scope,
        at,
      ),
      null,
    );
  }
  assert.equal(
    parseGitHubHistoryCheckpoint(
      { ...value, terminal: [{ ...terminal, observedAt: "2026-11-30T00:00:00Z" }] },
      scope,
      at,
    ),
    null,
  );
});

await test("every supported escaped deployment-policy label fits the shared persistence bound", async () => {
  const memory = memoryHistory();
  const source = historyReader([], undefined, { history: memory.store });
  const jobNames = Array.from(
    { length: 25 },
    (_, index) => String.fromCharCode(0xd800).repeat(510) + String(index),
  );
  const result = await source.read({ deployment: { workflowId: 8, jobNames } });
  assert.ok(result.ok);
  assert.ok(memory.value);
  assert.ok(memory.value.policyKey.length > 16_384);
  assert.ok(memory.value.policyKey.length <= GITHUB_HISTORY_MAX_POLICY_KEY_LENGTH);
  assert.ok(!result.value.issues.some((issue) => issue.message.includes("persistence")));
});
