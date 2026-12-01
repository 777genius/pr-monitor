import { hasText } from "./upstream/src/lib/text.js";
import type {
  RepositoryBoardProductionObservation,
  RepositoryBoardPullRequest,
  RepositoryBoardSnapshot,
} from "../models/repository-board.js";
import type { ImageBuild, Pr, Registry, Snapshot } from "./upstream/src/model.js";

const SHA = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const MAX_AGE_MS = 120_000;

function fresh(at: string, wall: number): boolean {
  const time = Date.parse(at);
  return (
    Number.isFinite(wall) && Number.isFinite(time) && time <= wall && wall - time <= MAX_AGE_MS
  );
}

function healthCommit(source: RepositoryBoardProductionObservation, wall: number): string | null {
  const health = source.health;
  return health &&
    fresh(health.observedAt, wall) &&
    hasText(health.commit) &&
    SHA.test(health.commit)
    ? health.commit
    : null;
}

type ProductionState = NonNullable<Pr["productionEvidence"]>["state"];

function healthStatus(source: RepositoryBoardProductionObservation, commit: string | null): string {
  const health = source.health;
  if (!health) {
    return source.registry?.latest ? "latest digest observed" : "registry unavailable";
  }
  if (!hasText(commit)) {
    return "health identity unavailable";
  }
  return health.healthy === true
    ? "healthy"
    : health.healthy === false
      ? "unhealthy"
      : "health unknown";
}

function liveImage(
  source: RepositoryBoardProductionObservation,
  wall: number,
  commit: string | null,
): Registry["live"] {
  const health = source.health;
  const image = source.registry;
  if (!health && !image) {
    return [];
  }
  return [
    {
      repo: image ? "ghcr.io/" + image.image : "environment:" + source.environment,
      kind: "generic",
      label: image?.image ?? source.environment,
      source: health ? "health" : "registry",
      observationOnly: true,
      observedAt: health?.observedAt ?? source.observedAt,
      commit,
      healthy: health && fresh(health.observedAt, wall) ? health.healthy : null,
      status: healthStatus(source, commit),
      tag: !health && image?.latest ? "latest" : null,
    },
  ];
}

function productionState(
  original: RepositoryBoardPullRequest,
  source: RepositoryBoardProductionObservation,
  commit: string | null,
): ProductionState {
  const health = source.health;
  const mergeTime = hasText(original.mergedAt) ? Date.parse(original.mergedAt) : NaN;
  // A health observation from before the PR merged cannot establish production state.
  if (
    !hasText(commit) ||
    !health ||
    !Number.isFinite(mergeTime) ||
    Date.parse(health.observedAt) < mergeTime ||
    health.healthy === null
  ) {
    return "unknown";
  }
  if (commit !== original.mergeCommitSha) {
    return "different-commit";
  }
  return health.healthy ? "observed-live" : "unhealthy";
}

function observationState(
  image: NonNullable<RepositoryBoardProductionObservation["registry"]>,
  expected: string,
  state: ProductionState,
): NonNullable<ImageBuild["observationState"]> {
  const revisionMatched =
    image.commitMatch === "revision-matched" && image.candidate?.revision === expected;
  if (!revisionMatched && image.commitMatch === "revision-mismatch") {
    return "unknown";
  }
  if (revisionMatched && state === "observed-live") {
    return "live";
  }
  if (revisionMatched && state === "different-commit") {
    return "not-current";
  }
  if (image.relation === "same-digest") {
    return "registry-latest";
  }
  return image.relation === "different-digest" ? "registry-other" : "unknown";
}

function projectBuild(
  source: RepositoryBoardProductionObservation,
  expected: string,
  state: ProductionState,
): ImageBuild[] {
  const image = source.registry;
  const build = image?.commit === expected ? image.candidate : null;
  if (!build || !hasText(image?.tag) || !/^sha256:[a-f0-9]{64}$/.test(build.digest)) {
    return [];
  }
  const observed = observationState(image, expected, state);
  return [
    {
      repo: "ghcr.io/" + image.image,
      kind: "generic",
      label: image.image,
      tag: image.tag,
      digest: build.digest,
      createdAt: build.createdAt,
      sizeBytes: build.sizeBytes,
      platforms: [...build.platforms],
      live: observed === "live",
      observationState: observed,
    },
  ];
}

function projectRowProduction(
  pr: Pr,
  original: RepositoryBoardPullRequest,
  source: RepositoryBoardProductionObservation,
  commit: string | null,
): ImageBuild[] {
  const expected = original.mergeCommitSha!;
  const health = source.health;
  const image = source.registry;
  const build = image?.commit === expected ? image.candidate : null;
  const buildKey = build && hasText(image?.tag) ? expected : null;
  const state = productionState(original, source, commit);
  pr.productionEvidence = {
    environment: source.environment,
    commit,
    observedAt: health && hasText(commit) ? health.observedAt : source.observedAt,
    state,
    buildKey,
  };
  if (pr.evidenceCoverage) {
    pr.evidenceCoverage.production = "partial";
  }
  return projectBuild(source, expected, state);
}

/** Admit only the selected target and an exact merge commit. No ancestry or live time is inferred. */
export function projectProduction(board: RepositoryBoardSnapshot, prs: Pr[]): Registry {
  const registry: Registry = { builds: {}, live: [], readAt: board.generatedAt };
  const source = board.production;
  const wall = Date.parse(board.generatedAt);
  if (!source || !fresh(source.observedAt, wall) || !source.environment) {
    return registry;
  }
  const commit = healthCommit(source, wall);
  registry.readAt = source.observedAt;
  registry.live = liveImage(source, wall, commit);
  const rows = new Map(prs.map((pr) => [pr.number, pr]));
  for (const original of board.pullRequests) {
    const pr = rows.get(original.number);
    if (
      !pr ||
      original.state !== "merged" ||
      !hasText(original.mergeCommitSha) ||
      !SHA.test(original.mergeCommitSha) ||
      original.baseBranch !== board.defaultBranch
    ) {
      continue;
    }
    const builds = projectRowProduction(pr, original, source, commit);
    if (builds.length > 0) {
      registry.builds[original.mergeCommitSha] = builds;
    }
  }
  return registry;
}

/**
 * Expire only native observations; upstream fixture snapshots retain historical
 * semantics. The renderer's timeline stays at the last snapshot's clock.
 * Keep the observed commit/digest as historical evidence, not a current claim.
 */
export function expireProductionObservation(snapshot: Snapshot, wall: number): Snapshot {
  const registryExpired = !fresh(snapshot.registry.readAt, wall);
  const retiredBuilds = new Set<string>();
  const changes = { observed: false };
  const prs = snapshot.prs.map((pr): Pr => {
    const evidence = pr.productionEvidence;
    if (!evidence || fresh(evidence.observedAt, wall)) {
      return pr;
    }
    if (hasText(evidence.buildKey)) {
      retiredBuilds.add(evidence.buildKey);
    }
    if (evidence.state === "unknown") {
      return pr;
    }
    changes.observed = true;
    return { ...pr, productionEvidence: { ...evidence, state: "unknown" } };
  });
  const builds = Object.fromEntries(
    Object.entries(snapshot.registry.builds).map(([key, items]) => [
      key,
      items.map((image): ImageBuild => {
        const state = image.observationState;
        if (
          !state ||
          state === "unknown" ||
          (!registryExpired &&
            !(retiredBuilds.has(key) && (state === "live" || state === "not-current")))
        ) {
          return image;
        }
        changes.observed = true;
        return { ...image, live: false, observationState: "unknown" };
      }),
    ]),
  );
  const live = snapshot.registry.live.map((item) => {
    if (
      !(item.observationOnly === true) ||
      fresh(item.observedAt ?? snapshot.registry.readAt, wall) ||
      item.status === "last observation expired"
    ) {
      return item;
    }
    changes.observed = true;
    return { ...item, healthy: null, status: "last observation expired" };
  });
  return changes.observed
    ? { ...snapshot, prs, registry: { ...snapshot.registry, builds, live } }
    : snapshot;
}
