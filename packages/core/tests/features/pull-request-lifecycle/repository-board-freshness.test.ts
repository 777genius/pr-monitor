import assert from "node:assert/strict";
import { test } from "node:test";
import { projectRepositoryBoardToInflight } from "../../../src/index.js";
import { board, generatedAt } from "./repository-board-fixtures.js";

await test("local source coverage never changes independently fresh GitHub evidence", () => {
  const source = board([]);
  for (const local of ["unavailable", "partial", "complete"] as const) {
    const snapshot = projectRepositoryBoardToInflight({
      ...source,
      githubObservedAt: "2026-11-30T11:59:00.000Z",
      coverage: {
        ...source.coverage,
        localWorktrees: local,
        localSessions: local,
        localProcesses: local,
      },
    });
    assert.equal(snapshot.sources.githubAt, "2026-11-30T11:59:00.000Z");
    assert.equal(snapshot.sources.githubError, null);
    assert.equal(snapshot.sources.localAt, "");
  }
  assert.equal(projectRepositoryBoardToInflight(source).sources.githubAt, generatedAt);
  assert.equal(projectRepositoryBoardToInflight(source).sources.githubError, null);
  const providerPartial = projectRepositoryBoardToInflight({
    ...source,
    coverage: { ...source.coverage, metadata: "partial" },
  });
  assert.match(providerPartial.sources.githubError ?? "", /partial/);
  const providerError = projectRepositoryBoardToInflight({
    ...source,
    issues: [
      { section: "workflows", code: "offline", message: "Unavailable provider", retryAt: null },
    ],
  });
  assert.match(providerError.sources.githubError ?? "", /partial/);
});
