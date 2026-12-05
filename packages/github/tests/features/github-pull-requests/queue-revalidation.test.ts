import assert from "node:assert/strict";
import { test } from "node:test";
import { projectRepositoryBoardToInflight } from "@pr-monitor/core";
import { repository, windowStart, ok } from "./board-fixture.js";
import { queueEntry, queueScenario } from "./queue-revalidation-fixture.js";

async function readBoard(f: ReturnType<typeof queueScenario>) {
  const result = await f.reader.repositoryBoard!({ repository, windowStart });
  assert.ok(result.ok);
  return {
    board: result.value,
    item: result.value.pullRequests[0]!,
    view: projectRepositoryBoardToInflight(result.value).prs[0]!,
  };
}

await test("current queue evidence is published only after the post-jobs provider proof within the total GraphQL budget", async () => {
  const f = queueScenario(4);
  const result = await readBoard(f);
  assert.equal(result.item.ci?.queue?.entryId, queueEntry().id);
  assert.ok(result.view.spans.some((span) => span.kind === "queue" && span.current === true));
  const jobRead = f.events.findIndex((event) => event.endsWith("/jobs"));
  const queueProof = f.events.lastIndexOf("graphql:repository-board-details");
  const headProof = f.events.lastIndexOf("rest:/repos/example/project/pulls/3");
  assert.ok(jobRead >= 0 && queueProof > jobRead && headProof > queueProof);
  assert.equal(f.events.filter((event) => event.startsWith("graphql:")).length, 4);
});

await test("same-head queue ejection during jobs clears metadata and withholds unverified queue history", async () => {
  const f = queueScenario();
  f.state.afterJobs = () => {
    f.state.queue = null;
  };
  const result = await readBoard(f);
  assert.equal(result.item.headSha, "a".repeat(40));
  assert.equal(result.item.queue, null);
  assert.equal(result.item.ci?.queue, undefined);
  assert.ok(!(result.item.ci?.history ?? []).some((entry) => entry.kind === "queue"));
  assert.ok(!result.view.spans.some((span) => span.kind === "queue"));
  assert.ok(
    result.board.issues.some(
      (issue) => issue.section === "merge_queue" && issue.code === "head_changed",
    ),
  );
});

await test("same-head requeue must preserve the exact entry, commit, repository and enqueue epoch to keep current jobs", async () => {
  const original = queueEntry();
  const replacements = [
    { ...original, id: "new-entry-same-commit" },
    { ...original, headCommit: { ...original.headCommit, oid: "d".repeat(40) } },
    { ...original, enqueuedAt: "2026-11-30T11:00:00Z" },
    { ...original, headCommit: { ...original.headCommit, repository: { id: "foreign" } } },
  ];
  for (const replacement of replacements) {
    const f = queueScenario();
    f.state.afterJobs = () => {
      f.state.queue = replacement;
    };
    const result = await readBoard(f);
    assert.equal(result.item.headSha, "a".repeat(40));
    assert.equal(result.item.queue?.id, replacement.id);
    assert.equal(result.item.ci?.queue, undefined);
    assert.ok(!result.view.spans.some((span) => span.kind === "queue"));
    assert.ok(result.board.issues.some((issue) => issue.code === "head_changed"));
  }
});

await test("a partial GraphQL proof and an exhausted shared budget cannot publish a current queue", async () => {
  const partial = queueScenario();
  partial.state.proofResponse = ok({
    data: { nodes: [{ id: "open-3", mergeQueueEntry: queueEntry() }] },
    errors: [{ message: "Queue field could not be read" }],
  });
  const partialBoard = await readBoard(partial);
  assert.equal(partialBoard.item.ci?.queue, undefined);
  assert.equal(partialBoard.item.queue, null);
  assert.ok(partialBoard.board.issues.some((issue) => issue.section === "merge_queue"));
  const bounded = queueScenario(3);
  const boundedBoard = await readBoard(bounded);
  assert.equal(boundedBoard.item.ci?.queue, undefined);
  assert.equal(boundedBoard.item.queue, null);
  assert.ok(boundedBoard.board.issues.some((issue) => issue.code === "truncated"));
  assert.equal(bounded.events.filter((event) => event.startsWith("graphql:")).length, 3);
});

await test("the final queue proof remains bound to the requested immutable PR node", async () => {
  const f = queueScenario();
  f.state.proofResponse = ok({
    data: { nodes: [{ id: "another-pull-request", mergeQueueEntry: queueEntry() }] },
  });
  const result = await f.reader.repositoryBoard!({ repository, windowStart });
  assert.ok(!result.ok);
  assert.equal(result.error.kind, "invalid_response");
});

await test("final queue permission denial fails closed and rate limiting retains the shared REST/GraphQL cooldown", async () => {
  const denied = queueScenario();
  denied.state.proofResponse = { status: 401, headers: {}, body: {} };
  const unauthorized = await denied.reader.repositoryBoard!({ repository, windowStart });
  assert.ok(!unauthorized.ok);
  assert.equal(unauthorized.error.kind, "unauthorized");
  const limited = queueScenario();
  limited.state.proofResponse = { status: 429, headers: { "retry-after": "120" }, body: {} };
  const first = await limited.reader.repositoryBoard!({ repository, windowStart });
  assert.ok(!first.ok);
  assert.equal(first.error.kind, "rate_limited");
  const calls = limited.events.length;
  const second = await limited.reader.repositoryBoard!({ repository, windowStart });
  assert.ok(!second.ok);
  assert.equal(second.error.kind, "rate_limited");
  assert.equal(limited.events.length, calls);
});
