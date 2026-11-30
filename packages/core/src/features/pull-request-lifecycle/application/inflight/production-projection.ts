import type { RepositoryBoardProductionObservation, RepositoryBoardSnapshot } from "../models/repository-board.js";
import type { Pr, Registry } from "./upstream/src/model.js";

const SHA = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const MAX_AGE_MS = 120_000;

function fresh(at: string, wall: number): boolean {
  const time = Date.parse(at);
  return Number.isFinite(wall) && Number.isFinite(time) && time <= wall && wall - time <= MAX_AGE_MS;
}

function healthCommit(source: RepositoryBoardProductionObservation, wall: number): string | null {
  const health = source.health;
  return health && fresh(health.observedAt, wall) && health.commit && SHA.test(health.commit)
    ? health.commit : null;
}

/** Admit only the selected target and an exact merge commit. No ancestry or live time is inferred. */
export function projectProduction(board: RepositoryBoardSnapshot, prs: Pr[]): Registry {
  const registry: Registry = { builds: {}, live: [], readAt: board.generatedAt };
  const source = board.production;
  const wall = Date.parse(board.generatedAt);
  if (!source || !fresh(source.observedAt, wall) || !source.environment) return registry;
  registry.readAt = source.observedAt;
  const commit = healthCommit(source, wall);
  const health = source.health;
  const image = source.registry;
  const label = image?.image ?? source.environment;
  if (health || image) registry.live.push({
    repo: image ? "ghcr.io/" + image.image : "environment:" + source.environment,
    kind: "generic", label, source: health ? "health" : "registry", observationOnly: true,
    commit,
    healthy: health && fresh(health.observedAt, wall) ? health.healthy : null,
    status: health ? (commit ? health.healthy === true ? "healthy" : health.healthy === false ? "unhealthy" : "health unknown" : "health identity unavailable")
      : image?.latest ? "latest digest observed" : "registry unavailable",
    tag: !health && image?.latest ? "latest" : null,
  });
  const rows = new Map(prs.map((pr) => [pr.number, pr]));
  for (const original of board.pullRequests) {
    const pr = rows.get(original.number);
    if (!pr || original.state !== "merged" || !original.mergeCommitSha ||
        !SHA.test(original.mergeCommitSha) || original.baseBranch !== board.defaultBranch) continue;
    const expected = original.mergeCommitSha;
    // A health observation from before the PR merged cannot establish its production state.
    const mergeTime = original.mergedAt ? Date.parse(original.mergedAt) : NaN;
    const observedAfterMerge = !!health && Number.isFinite(mergeTime) && Date.parse(health.observedAt) >= mergeTime;
    const state = !commit || !health || !observedAfterMerge || health.healthy === null ? "unknown"
      : commit !== expected ? "different-commit"
      : health?.healthy === true ? "observed-live" : "unhealthy";
    const build = image?.commit === expected ? image.candidate : null;
    const buildKey = build && image?.tag ? expected : null;
    pr.productionEvidence = { environment: source.environment, commit, observedAt: health && commit ? health.observedAt : source.observedAt, state, buildKey };
    if (pr.evidenceCoverage) pr.evidenceCoverage.production = "partial";
    if (!build || !image?.tag || !buildKey || !/^sha256:[a-f0-9]{64}$/.test(build.digest)) continue;
    const revisionMatched = image.commitMatch === "revision-matched" && build.revision === expected;
    const observationState = !revisionMatched && image.commitMatch === "revision-mismatch" ? "unknown"
      : revisionMatched && state === "observed-live" ? "live"
      : revisionMatched && state === "different-commit" ? "not-current"
      : image.relation === "same-digest" ? "registry-latest"
      : image.relation === "different-digest" ? "registry-other" : "unknown";
    registry.builds[buildKey] = [{
      repo: "ghcr.io/" + image.image, kind: "generic", label: image.image, tag: image.tag,
      digest: build.digest, createdAt: build.createdAt, sizeBytes: build.sizeBytes,
      platforms: [...build.platforms], live: observationState === "live", observationState,
    }];
  }
  return registry;
}
