import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildInflightRows,
  projectRepositoryBoardToInflight,
  summarizeInflightRows,
  type InflightSnapshot,
  type InflightSpan,
} from "../../../src/index.js";
import { board, generatedAt, pr } from "./repository-board-fixtures.js";

const startedAt = "2026-11-30T10:00:00.000Z";
const deployedAt = "2026-11-30T11:00:00.000Z";
const now = Date.parse(generatedAt);

function legacySnapshot(): InflightSnapshot {
  const snapshot = projectRepositoryBoardToInflight(
    board([pr({ state: "merged", mergedAt: startedAt })]),
  );
  const source = { ...snapshot.prs[0]! };
  delete source.evidenceCoverage;
  const running = (kind: "verify" | "deploy"): InflightSpan => ({
    kind,
    label: kind,
    start: startedAt,
    end: null,
    outcome: "running",
  });
  return {
    ...snapshot,
    prs: [
      { ...source, number: 1, spans: [running("verify")] },
      { ...source, number: 2, spans: [running("deploy")] },
      { ...source, number: 3, spans: [], mergedAt: "2026-11-29T10:00:00.000Z" },
      {
        ...source,
        number: 4,
        spans: [{ ...running("deploy"), end: deployedAt, outcome: "success" }],
      },
    ],
  };
}

await test("landed summary counts the original history section without active post-merge shipping", () => {
  const rows = buildInflightRows(legacySnapshot(), now);
  assert.deepEqual(
    rows.map((row) => row.status.kind),
    ["building", "deploying", "merged", "live"],
  );
  const summary = summarizeInflightRows(rows);
  assert.equal(summary.landed, 2);
  assert.deepEqual(
    summary.landedPrs.map((item) => item.pr),
    [4, 3],
  );
  assert.equal(summary.lastDeploy, Date.parse(deployedAt));
});

await test("a shipping row joins landed history only when its observed deploy completes", () => {
  const snapshot = legacySnapshot();
  const completedAt = "2026-11-30T11:30:00.000Z";
  const finished: InflightSnapshot = {
    ...snapshot,
    prs: snapshot.prs.map((item) =>
      item.number === 2
        ? {
            ...item,
            spans: item.spans.map((span) => ({ ...span, end: completedAt, outcome: "success" })),
          }
        : item,
    ),
  };
  const rows = buildInflightRows(finished, now);
  assert.equal(rows.find((row) => row.pr.number === 2)?.status.kind, "live");
  assert.equal(rows.find((row) => row.pr.number === 1)?.status.kind, "building");
  const summary = summarizeInflightRows(rows);
  assert.equal(summary.landed, 3);
  assert.deepEqual(
    summary.landedPrs.map((item) => item.pr),
    [2, 4, 3],
  );
  assert.equal(summary.lastDeploy, Date.parse(completedAt));
});
