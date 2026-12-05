import assert from "node:assert/strict";
import { test } from "node:test";
import {
  expireProductionObservation,
  projectRepositoryBoardToInflight,
  type RepositoryBoardRegistryObservation,
} from "../../../src/index.js";
import { generatedAt } from "./repository-board-fixtures.js";
import { mergeA, replacementSha, shippingBoard } from "./shipping-fixture.js";

function image(name: string, digest: string): RepositoryBoardRegistryObservation {
  const manifest = {
    digest: `sha256:${digest.repeat(64)}`,
    revision: replacementSha,
    platforms: ["linux/amd64", "linux/arm64"],
    sizeBytes: 1200,
    createdAt: null,
  };
  return {
    image: name,
    commit: replacementSha,
    tag: replacementSha,
    candidate: manifest,
    latest: manifest,
    commitMatch: "revision-matched",
    relation: "same-digest",
  };
}

await test("multiple verified images share the proven shipper commit without losing their platforms or provenance", () => {
  const source = shippingBoard();
  const first = image("example/api", "a");
  const second = image("example/worker", "b");
  const snapshot = projectRepositoryBoardToInflight({
    ...source,
    production: {
      ...source.production!,
      registry: first,
      registries: [first, second],
      health: { commit: replacementSha, healthy: true, observedAt: generatedAt },
    },
  });
  assert.deepEqual(
    snapshot.registry.builds[replacementSha]?.map((item) => item.repo),
    ["ghcr.io/example/api", "ghcr.io/example/worker"],
  );
  assert.equal(
    snapshot.registry.builds[replacementSha]?.every((item) => item.live),
    true,
  );
  assert.deepEqual(snapshot.registry.builds[replacementSha]?.[1]?.platforms, [
    "linux/amd64",
    "linux/arm64",
  ]);
  assert.equal(snapshot.registry.live.length, 2);
  assert.equal(
    snapshot.registry.live.every((item) => item.commit === replacementSha && item.healthy === true),
    true,
  );
  const expired = expireProductionObservation(snapshot, Date.parse(generatedAt) + 120_001);
  assert.equal(
    expired.registry.builds[replacementSha]?.every((item) => !item.live),
    true,
  );
  assert.equal(
    expired.registry.live.every((item) => item.healthy === null),
    true,
  );
});

await test("failed secondary images remain unknown while a verified sibling and target health survive", () => {
  const source = shippingBoard();
  const failed = {
    ...image("example/worker", "b"),
    candidate: null,
    latest: null,
    commitMatch: "unknown" as const,
    relation: "unknown" as const,
  };
  const snapshot = projectRepositoryBoardToInflight({
    ...source,
    production: {
      ...source.production!,
      registry: image("example/api", "a"),
      registries: [failed],
      health: { commit: replacementSha, healthy: true, observedAt: generatedAt },
    },
  });
  assert.equal(snapshot.prs[0]?.productionEvidence?.state, "observed-live");
  assert.equal(snapshot.registry.builds[replacementSha]?.length, 1);
  const unavailable = snapshot.registry.live.find((item) => item.repo === "ghcr.io/example/worker");
  assert.equal(unavailable?.commit, null);
  assert.equal(unavailable.healthy, null);
  assert.equal(unavailable.source, "registry");
  assert.equal(unavailable.status, "registry unavailable");
});

await test("rollback and revision mismatch never mark newer images live, and image expansion stays bounded", () => {
  const source = shippingBoard();
  const primary = image("example/api", "a");
  const snapshot = projectRepositoryBoardToInflight({
    ...source,
    production: {
      ...source.production!,
      registry: primary,
      registries: ["worker", "web", "tools", "extra", "overflow"].map((name) =>
        image(`example/${name}`, "b"),
      ),
      health: { commit: mergeA, healthy: true, observedAt: generatedAt },
    },
  });
  assert.equal(snapshot.registry.builds[replacementSha]?.length, 4);
  assert.equal(snapshot.registry.live.length, 4);
  assert.equal(
    snapshot.registry.builds[replacementSha]?.some((item) => item.live),
    false,
  );
  assert.equal(
    snapshot.registry.live.some((item) => item.healthy === true),
    false,
  );
  const mismatch = projectRepositoryBoardToInflight({
    ...source,
    production: {
      ...source.production!,
      registry: { ...primary, commitMatch: "revision-mismatch" },
      health: { commit: replacementSha, healthy: true, observedAt: generatedAt },
    },
  });
  assert.equal(mismatch.registry.builds[replacementSha]?.[0]?.live, false);
  assert.equal(mismatch.registry.live[0]?.healthy, null);
});
