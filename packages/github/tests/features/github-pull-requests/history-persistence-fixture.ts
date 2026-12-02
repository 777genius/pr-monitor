import assert from "node:assert/strict";
import type {
  GitHubHistoryCheckpoint,
  GitHubHistoryScope,
  GitHubHistoryStore,
} from "../../../src/index.js";
import { reconciliationScenario } from "./board-ci-reconciliation-fixture.js";

export function memoryHistory() {
  let value: GitHubHistoryCheckpoint | null = null;
  const loads: GitHubHistoryScope[] = [];
  const stages: GitHubHistoryCheckpoint[] = [];
  const store: GitHubHistoryStore = {
    async load(scope) {
      loads.push(scope);
      return structuredClone(value);
    },
    async stage(scope, checkpoint) {
      assert.equal(checkpoint.repositoryId, scope.repositoryId);
      assert.equal(checkpoint.policyKey, scope.policyKey);
      value = structuredClone(checkpoint);
      stages.push(value);
    },
  };
  return {
    store,
    loads,
    stages,
    get value() {
      return value;
    },
    set value(next: GitHubHistoryCheckpoint | null) {
      value = next;
    },
  };
}

export async function seededHistory() {
  const source = reconciliationScenario();
  const memory = memoryHistory();
  const store: GitHubHistoryStore = {
    ...memory.store,
    async load(scope, signal) {
      assert.ok(
        source.inventoryCalls.some((call) => call.operation === "repository-board-inventory"),
        "History was read before fresh immutable inventory",
      );
      return memory.store.load(scope, signal);
    },
  };
  source.restart({ history: store });
  source.completeOld("success");
  source.state.clock += 60_000;
  const first = await source.board();
  assert.equal(memory.value?.terminal.length, 1);
  assert.ok(!first.board.issues.some((issue) => issue.message.includes("persistence")));
  return { source, memory, store, first };
}
