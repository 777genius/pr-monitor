import assert from "node:assert/strict";
import { test } from "node:test";
import {
  inflightTimeSplit,
  agentAbsence,
  buildInflightRows,
  groupInflightRows,
  projectRepositoryBoardToInflight,
  statusMeaning,
  summarizeInflightRows,
  waitingOn,
} from "../../../src/index.js";
import { generatedAt, pr, board, workflowRun } from "./repository-board-fixtures.js";

await test("repository board projection does not invent CI, production, agent spans or ETAs", () => {
  const projected = projectRepositoryBoardToInflight(board([pr()]));
  assert.equal(projected.prs.length, 1);
  assert.deepEqual(projected.prs[0]?.spans, []);
  assert.equal(projected.prs[0].evidenceCoverage?.checks, "unavailable");
  assert.equal(projected.prs[0].evidenceCoverage.production, "unavailable");
  assert.deepEqual(projected.sessions, []);
  const row = buildInflightRows(projected, Date.parse(generatedAt))[0];
  assert.equal(row?.forecast.landsAt, null);
  assert.equal(row.status.fact, "CI evidence unavailable");
});

await test("queue and unresolved review evidence survive while partial thread counts remain lower bounds", () => {
  const item = pr({
    queue: { id: "queue-7", position: 2, state: "MERGEABLE", estimatedTimeToMerge: 240 },
    reviewThreads: [
      {
        id: "thread-1",
        isResolved: false,
        isOutdated: false,
        path: "src/index.ts",
        line: 8,
        comments: [],
        commentsComplete: true,
      },
    ],
    reviewThreadCount: 101,
    reviewThreadsComplete: false,
    timeline: [
      {
        id: "event-1",
        kind: "enqueued",
        createdAt: "2026-11-30T10:00:00.000Z",
        actor: "maintainer",
        commitSha: null,
        ref: null,
        reason: null,
      },
    ],
    timelineComplete: false,
  });
  const projected = projectRepositoryBoardToInflight(
    board([item], {
      coverage: {
        openPullRequests: "complete",
        historyPullRequests: "complete",
        metadata: "complete",
        reviewThreads: "partial",
        timeline: "partial",
      },
    }),
  );
  const value = projected.prs[0]!;
  assert.equal(value.queue?.position, 2);
  assert.equal(value.queue.etaSeconds, 240);
  assert.equal(
    value.markers.some((marker) => marker.kind === "enqueued"),
    true,
  );
  assert.equal(value.reviewThreadsComplete, false);
  assert.equal(value.unresolvedThreads, 1);
  assert.deepEqual(value.needsYou, ["review-threads"]);
  const row = buildInflightRows(projected, Date.parse(generatedAt))[0];
  assert.equal(row?.status.kind, "queued");
  assert.equal(row.forecast.landsAt, null);
});

await test("an unknown queue position cannot precede a confirmed first entry or create a live estimate", () => {
  const projected = projectRepositoryBoardToInflight(
    board([
      pr({
        queue: { id: "queue-7", position: null, state: "MERGEABLE", estimatedTimeToMerge: null },
      }),
      pr({
        number: 8,
        nodeId: "PR_node_8",
        queue: { id: "queue-8", position: 1, state: "MERGEABLE", estimatedTimeToMerge: null },
      }),
      pr({
        number: 9,
        nodeId: "PR_node_9",
        queue: { id: "queue-9", position: 2, state: "QUEUED", estimatedTimeToMerge: null },
      }),
    ]),
  );
  const now = Date.parse(generatedAt);
  const rows = buildInflightRows(
    { ...projected, medians: { checks: 600, queue: 600, verify: 300, deploy: 120 } },
    now,
  );
  const unknown = rows.find((row) => row.pr.number === 7)!;
  assert.equal(unknown.pr.queue?.position, null);
  assert.equal(unknown.queueAhead, null);
  assert.deepEqual(unknown.forecast.segments, []);
  assert.equal(unknown.forecast.landsAt, null);
  assert.equal(unknown.status.text, "In queue");
  assert.equal(unknown.status.fact, "built green, queue order unavailable");
  const first = rows.find((row) => row.pr.number === 8)!;
  assert.equal(first.queueAhead, null);
  assert.equal(first.status.text, "1st in queue");
  assert.equal(first.status.fact, "built green, merging");
  assert.equal(first.forecast.landsAt, now + 420_000);
  const second = rows.find((row) => row.pr.number === 9)!;
  assert.equal(second.queueAhead, 8);
  assert.equal(second.status.text, "2nd in queue");
  assert.equal(second.forecast.landsAt, now + 1_020_000);
});

await test("queue gaps and duplicate positions cannot invent a predecessor or live estimate", () => {
  const cases: Array<{ positions: Array<number | null>; confirmed: number }> = [
    { positions: [null, 2], confirmed: 0 },
    { positions: [1, 3], confirmed: 1 },
    { positions: [1, 2, 2, 3], confirmed: 1 },
    { positions: [1, 1, 2], confirmed: 0 },
  ];
  const now = Date.parse(generatedAt);
  for (const { positions, confirmed } of cases) {
    const projected = projectRepositoryBoardToInflight(
      board(
        positions.map((position, index) =>
          pr({
            number: index + 7,
            nodeId: `PR_node_${index + 7}`,
            queue: {
              id: `queue-${index + 7}`,
              position,
              state: "MERGEABLE",
              estimatedTimeToMerge: null,
            },
          }),
        ),
      ),
    );
    const rows = buildInflightRows(
      { ...projected, medians: { checks: 600, queue: 600, verify: 300, deploy: 120 } },
      now,
    );
    for (const [index, row] of rows.entries()) {
      assert.equal(row.queueAhead, null);
      if (index < confirmed) {
        assert.equal(row.forecast.landsAt, now + 420_000);
      } else {
        assert.deepEqual(row.forecast.segments, []);
        assert.equal(row.forecast.landsAt, null);
        assert.notEqual(row.status.fact, "built green, merging");
      }
    }
  }
});

await test("force-pushed head SHA remains visible as a commit marker without inventing a marker for deleted refs", () => {
  const item = pr({
    timeline: [
      {
        id: "force-push",
        kind: "head-updated",
        createdAt: "2026-11-30T09:00:00.000Z",
        actor: "maintainer",
        commitSha: "d".repeat(40),
        ref: null,
        reason: null,
      },
      {
        id: "deleted-ref",
        kind: "head-updated",
        createdAt: "2026-11-30T10:00:00.000Z",
        actor: "maintainer",
        commitSha: null,
        ref: "feature",
        reason: null,
      },
    ],
  });
  const markers = projectRepositoryBoardToInflight(board([item])).prs[0]!.markers;
  assert.deepEqual(
    markers.filter((marker) => marker.kind === "commit"),
    [{ kind: "commit", at: "2026-11-30T09:00:00.000Z", label: "ddddddd", ok: true }],
  );
});

await test("missing agent and production evidence is not presented as confirmed absence", () => {
  const failed = pr({ ci: { runs: [workflowRun()], coverage: "complete" } });
  const merged = pr({ number: 8, state: "merged", mergedAt: "2026-11-30T11:00:00Z" });
  const projected = projectRepositoryBoardToInflight(board([failed, merged]));
  const rows = buildInflightRows(projected, Date.parse(generatedAt));
  assert.equal(rows[0]?.status.kind, "failed");
  assert.equal(summarizeInflightRows(rows).needYou.failing, 0);
  assert.match(agentAbsence(undefined, rows[0].pr).short, /incomplete/);
  assert.match(waitingOn(rows[0].status, false, rows[0].pr) ?? "", /unknown/);
  assert.match(statusMeaning(rows[1]!.status, rows[1]!.pr), /incomplete/);
});

await test("stack relations require an exact destination-repository base branch and SHA", () => {
  const parent = pr({
    number: 1,
    nodeId: "p1",
    headRepositoryId: "repo-node",
    headBranch: "parent",
    headSha: "c".repeat(40),
  });
  const child = pr({ number: 2, nodeId: "p2", baseBranch: "parent", baseSha: parent.headSha });
  const wrongSha = pr({ number: 3, nodeId: "p3", baseBranch: "parent", baseSha: "d".repeat(40) });
  const fork = pr({ number: 4, nodeId: "p4", headBranch: "parent", headSha: parent.headSha });
  const projected = projectRepositoryBoardToInflight(board([parent, child, wrongSha, fork]));
  assert.equal(projected.prs[1]?.stackParent, 1);
  assert.deepEqual(projected.prs[0]?.stackChildren, [2]);
  assert.equal(projected.prs[2]?.stackParent, null);
  const ambiguous = projectRepositoryBoardToInflight(
    board([parent, child, { ...parent, number: 5, nodeId: "p5" }]),
  );
  assert.equal(ambiguous.prs[1]?.stackParent, null);
});

await test("cyclic and default-branch stack links are withheld", () => {
  const a = pr({
    number: 1,
    headRepositoryId: "repo-node",
    headBranch: "a",
    headSha: "a".repeat(40),
    baseBranch: "b",
    baseSha: "b".repeat(40),
  });
  const b = pr({
    number: 2,
    headRepositoryId: "repo-node",
    headBranch: "b",
    headSha: "b".repeat(40),
    baseBranch: "a",
    baseSha: a.headSha,
  });
  const projected = projectRepositoryBoardToInflight(board([a, b]));
  assert.ok(
    projected.prs.every((item) => item.stackParent === null && item.stackChildren.length === 0),
  );
  const main = pr({
    number: 3,
    headRepositoryId: "repo-node",
    headBranch: "main",
    headSha: a.baseSha!,
  });
  const defaultChild = pr({ number: 4, baseBranch: "main", baseSha: main.headSha });
  assert.equal(
    projectRepositoryBoardToInflight(board([main, defaultChild])).prs[1]?.stackParent,
    null,
  );
});

await test("24-hour PR-time buckets union overlapping workflows, clip history and preserve parallel PR time", () => {
  const rows = projectRepositoryBoardToInflight(board([pr(), pr({ number: 8 })])).prs;
  const first = rows[0]!;
  const second = rows[1]!;
  first.spans = [
    {
      kind: "checks",
      start: "2026-11-30T08:00:00Z",
      end: "2026-11-30T10:00:00Z",
      outcome: "failure",
      label: "CI A",
    },
    {
      kind: "checks",
      start: "2026-11-30T09:00:00Z",
      end: "2026-11-30T11:00:00Z",
      outcome: "success",
      label: "CI B",
    },
    {
      kind: "queue",
      start: "2026-11-30T10:30:00Z",
      end: "2026-11-30T11:30:00Z",
      outcome: "success",
      label: "Queue",
    },
  ];
  second.spans = [
    {
      kind: "checks",
      start: "2026-11-29T11:00:00Z",
      end: "2026-11-29T13:00:00Z",
      outcome: "success",
      label: "Previous day",
    },
    {
      kind: "checks",
      start: "2026-11-30T09:00:00Z",
      end: "2026-11-30T10:00:00Z",
      outcome: "success",
      label: "CI",
    },
  ];
  const result = inflightTimeSplit(rows, Date.parse(generatedAt));
  assert.equal(result.parts.find((part) => part.bucket === "checks")?.ms, 4.5 * 3_600_000);
  assert.equal(result.parts.find((part) => part.bucket === "queue")?.ms, 3_600_000);
  assert.equal(result.totalMs, 5.5 * 3_600_000);
});

await test("stale historical failure does not claim unobserved red waiting time", () => {
  const rows = projectRepositoryBoardToInflight(board([pr()])).prs;
  rows[0]!.spans = [
    {
      kind: "checks",
      start: "2026-11-30T08:00:00Z",
      end: "2026-11-30T09:00:00Z",
      outcome: "failure",
      label: "Old CI",
      current: false,
    },
  ];
  const result = inflightTimeSplit(rows, Date.parse(generatedAt));
  assert.equal(result.totalMs, 3_600_000);
  assert.ok(result.parts.every((part) => part.bucket !== "red"));
});

await test("legacy conversation grouping preserves original wording without claiming platform for live evidence", () => {
  const snapshot = projectRepositoryBoardToInflight(
    board([pr({ draft: true }), pr({ number: 8, nodeId: "PR_node_8", draft: true })]),
  );
  const now = Date.parse(generatedAt);
  const group = (value: typeof snapshot) =>
    groupInflightRows(buildInflightRows(value, now), now, "conversation", "number").find(
      (item) => item.key === "none",
    );
  const live = group(snapshot);
  assert.equal(live?.title, "No linked session");
  assert.equal(live.explain, "PRs whose branches no linked session was observed for.");
  const legacyPrs = snapshot.prs.map((value) => {
    const legacy = { ...value };
    delete legacy.evidenceCoverage;
    return legacy;
  });
  const legacy = group({ ...snapshot, prs: legacyPrs });
  assert.equal(legacy?.title, "No session found on this Mac");
  assert.equal(legacy.explain, "PRs whose branches no agent session on this Mac has worked on.");
  assert.equal(
    group({ ...snapshot, prs: [legacyPrs[0]!, snapshot.prs[1]!] })?.title,
    "No linked session",
  );
});
