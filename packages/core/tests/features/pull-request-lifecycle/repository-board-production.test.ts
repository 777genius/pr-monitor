import assert from "node:assert/strict";
import { test } from "node:test";
import {
  expireProductionObservation,
  buildInflightRows,
  projectRepositoryBoardToInflight,
  statusMeaning,
  summarizeInflightRows,
} from "../../../src/index.js";
import { generatedAt, pr, board, workflowRun } from "./repository-board-fixtures.js";

await test("merged PR without production evidence is not called nothing-to-deploy", () => {
  const item = pr({
    state: "merged",
    mergedAt: "2026-11-30T11:00:00.000Z",
    mergeCommitSha: "c".repeat(40),
    timeline: [
      {
        id: "merged-event",
        kind: "merged",
        createdAt: "2026-11-30T11:00:00.000Z",
        actor: "maintainer",
        commitSha: "c".repeat(40),
        ref: null,
        reason: null,
      },
    ],
  });
  const projected = projectRepositoryBoardToInflight(board([item]));
  const row = buildInflightRows(projected, Date.parse(generatedAt))[0];
  assert.equal(row?.status.kind, "merged");
  assert.equal(row.status.fact, "production evidence unavailable");
  assert.equal(row.forecast.landsAt, null);
});

await test("exact merge commit CI appears as build evidence, never as deployment", () => {
  const mergeCommitSha = "c".repeat(40);
  const merged = pr({
    state: "merged",
    mergedAt: "2026-11-30T10:00:00Z",
    mergeCommitSha,
    ci: {
      coverage: "complete",
      runs: [
        workflowRun({
          headSha: mergeCommitSha,
          event: "push",
          headBranch: "main",
          status: "in_progress",
          conclusion: null,
          createdAt: "2026-11-30T10:01:00Z",
          startedAt: "2026-11-30T10:02:00Z",
          jobs: [],
        }),
        workflowRun({ id: 101, headSha: "d".repeat(40), event: "push", headBranch: "main" }),
      ],
    },
  });
  const projected = projectRepositoryBoardToInflight(board([merged]));
  const row = buildInflightRows(projected, Date.parse(generatedAt))[0]!;
  assert.deepEqual(
    row.pr.spans.map((span) => span.kind),
    ["verify"],
  );
  assert.equal(row.status.kind, "building");
  assert.equal(row.pr.shippedBy, null);
  assert.equal(row.forecast.landsAt, null);
  assert.match(statusMeaning(row.status, row.pr), /Deployment has not been established/);
});

await test("a successful reported deployment never establishes current production identity", () => {
  const mergeSha = "c".repeat(40);
  const merged = pr({
    state: "merged",
    mergedAt: "2026-11-30T10:00:00Z",
    mergeCommitSha: mergeSha,
    ci: {
      coverage: "complete",
      runs: [],
      deployments: {
        coverage: "complete",
        items: [
          {
            id: 1,
            sha: mergeSha,
            environment: "staging",
            createdAt: "2026-11-30T10:30:00Z",
            coverage: "complete",
            statuses: [{ id: 2, state: "success", createdAt: "2026-11-30T11:00:00Z" }],
          },
        ],
      },
    },
  });
  const row = buildInflightRows(
    projectRepositoryBoardToInflight(board([merged])),
    Date.parse(generatedAt),
  )[0]!;
  assert.equal(row.status.kind, "merged");
  assert.equal(row.pr.deploymentReports?.[0]?.state, "success");
  assert.equal(row.pr.shippedBy, null);
  assert.equal(row.forecast.landsAt, null);
});

await test("selected target observes an exact healthy merge commit without inventing deployment time", () => {
  const mergeSha = "c".repeat(40);
  const item = pr({ state: "merged", mergedAt: "2026-11-30T10:00:00Z", mergeCommitSha: mergeSha });
  const production = {
    environment: "production",
    observedAt: generatedAt,
    health: { commit: mergeSha, healthy: true, observedAt: generatedAt },
    registry: null,
  };
  const snapshot = projectRepositoryBoardToInflight(board([item], { production }));
  const row = buildInflightRows(snapshot, Date.parse(generatedAt))[0]!;
  assert.equal(row.status.kind, "live");
  assert.equal(row.pr.shippedBy, null);
  assert.equal(
    row.pr.spans.some((s) => s.kind === "deploy"),
    false,
  );
  assert.equal(row.forecast.landsAt, null);
  assert.equal(summarizeInflightRows([row]).landed, 1);
  for (const health of [
    { ...production.health, commit: "d".repeat(40) },
    { ...production.health, healthy: false },
    { ...production.health, observedAt: "2026-11-30T11:50:00Z" },
  ]) {
    const other = projectRepositoryBoardToInflight(
      board([item], { production: { ...production, health } }),
    );
    assert.notEqual(buildInflightRows(other, Date.parse(generatedAt))[0]?.status.kind, "live");
  }
});

await test("registry latest remains registry evidence rather than production health", () => {
  const mergeSha = "c".repeat(40);
  const manifest = {
    digest: "sha256:" + "d".repeat(64),
    revision: null,
    platforms: ["linux/amd64"],
    sizeBytes: 100,
    createdAt: null,
  };
  const snapshot = projectRepositoryBoardToInflight(
    board([pr({ state: "merged", mergedAt: "2026-11-30T10:00:00Z", mergeCommitSha: mergeSha })], {
      production: {
        environment: "production",
        observedAt: generatedAt,
        health: null,
        registry: {
          image: "example/project",
          commit: mergeSha,
          tag: mergeSha,
          candidate: manifest,
          latest: manifest,
          commitMatch: "tag-only",
          relation: "same-digest",
        },
      },
    }),
  );
  assert.equal(snapshot.registry.builds[mergeSha]?.[0]?.observationState, "registry-latest");
  assert.equal(snapshot.registry.builds[mergeSha][0].live, false);
  assert.equal(snapshot.registry.live[0]?.source, "registry");
  assert.notEqual(buildInflightRows(snapshot, Date.parse(generatedAt))[0]?.status.kind, "live");
});

await test("native publication preserves GitHub source time and ignores pre-merge health observations", () => {
  const mergeSha = "c".repeat(40);
  const githubObservedAt = "2026-11-30T11:59:40Z";
  const item = pr({ state: "merged", mergedAt: "2026-11-30T11:59:30Z", mergeCommitSha: mergeSha });
  const source = board([item], {
    githubObservedAt,
    production: {
      environment: "production",
      observedAt: generatedAt,
      health: { commit: mergeSha, healthy: true, observedAt: "2026-11-30T11:59:20Z" },
      registry: null,
    },
  });
  const projected = projectRepositoryBoardToInflight(source);
  assert.equal(projected.sources.githubAt, githubObservedAt);
  assert.equal(projected.prs[0]?.productionEvidence?.state, "unknown");
  assert.notEqual(buildInflightRows(projected, Date.parse(generatedAt))[0]?.status.kind, "live");
});

await test("native production observations expire against wall clock without mutating historical evidence or timeline time", () => {
  const mergeSha = "c".repeat(40);
  const manifest = {
    digest: "sha256:" + "d".repeat(64),
    revision: mergeSha,
    platforms: ["linux/amd64"],
    sizeBytes: 100,
    createdAt: null,
  };
  const snapshot = projectRepositoryBoardToInflight(
    board([pr({ state: "merged", mergedAt: "2026-11-30T10:00:00Z", mergeCommitSha: mergeSha })], {
      production: {
        environment: "production",
        observedAt: generatedAt,
        health: { commit: mergeSha, healthy: true, observedAt: generatedAt },
        registry: {
          image: "example/project",
          commit: mergeSha,
          tag: mergeSha,
          candidate: manifest,
          latest: manifest,
          commitMatch: "revision-matched",
          relation: "same-digest",
        },
      },
    }),
  );
  const at = Date.parse(generatedAt);
  assert.equal(expireProductionObservation(snapshot, at + 120_000), snapshot);
  const expired = expireProductionObservation(snapshot, at + 120_001);
  assert.equal(expired.generatedAt, snapshot.generatedAt);
  assert.equal(expired.prs[0]?.productionEvidence?.state, "unknown");
  assert.equal(expired.prs[0].productionEvidence.commit, mergeSha);
  assert.equal(expired.registry.builds[mergeSha]?.[0]?.observationState, "unknown");
  assert.equal(expired.registry.builds[mergeSha][0].live, false);
  assert.equal(expired.registry.live[0]?.healthy, null);
  assert.equal(expired.registry.live[0].status, "last observation expired");
  assert.notEqual(buildInflightRows(expired, at)[0]?.status.kind, "live");
  assert.equal(snapshot.prs[0]?.productionEvidence?.state, "observed-live");
  assert.equal(snapshot.registry.builds[mergeSha]?.[0]?.live, true);
  assert.equal(expireProductionObservation(expired, at + 130_000), expired);
});

await test("a target health observation expires at its own timestamp even without a matching merged row", () => {
  const healthAt = "2026-11-30T11:59:50Z";
  const snapshot = projectRepositoryBoardToInflight(
    board([], {
      production: {
        environment: "production",
        observedAt: generatedAt,
        health: { commit: "c".repeat(40), healthy: true, observedAt: healthAt },
        registry: null,
      },
    }),
  );
  assert.equal(snapshot.registry.live[0]?.observedAt, healthAt);
  const expired = expireProductionObservation(snapshot, Date.parse(healthAt) + 120_001);
  assert.equal(expired.registry.live[0]?.healthy, null);
  assert.equal(expired.registry.live[0].status, "last observation expired");
});
