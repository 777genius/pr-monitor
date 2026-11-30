import type { RepositoryBoardPullRequest, RepositoryBoardSnapshot } from "../models/repository-board.js";
import type { Snapshot as InflightSnapshot, Pr as InflightPr, Marker as InflightMarker } from "./upstream/src/model.js";

function mapMarker(pr: RepositoryBoardPullRequest): InflightMarker[] {
  const markers: InflightMarker[] = [
    { kind: "opened", at: pr.createdAt, label: "Opened", ok: true },
  ];
  for (const event of pr.timeline) {
    if (event.kind === "enqueued") markers.push({ kind: "enqueued", at: event.createdAt, label: "Added to merge queue", ok: true });
    else if (event.kind === "ejected") markers.push({ kind: "ejected", at: event.createdAt, label: event.reason ?? "Removed from merge queue", ok: false });
    else if (event.kind === "merged") markers.push({ kind: "merged", at: event.createdAt, label: "Merged", ok: true });
    else if ((event.kind === "commit" || event.kind === "head-updated") && event.commitSha) markers.push({ kind: "commit", at: event.createdAt, label: event.commitSha.slice(0, 7), ok: true });
  }
  if (pr.mergedAt && !markers.some((marker) => marker.kind === "merged"))
    markers.push({ kind: "merged", at: pr.mergedAt, label: "Merged", ok: true });
  return markers.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

function mapPullRequest(pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot): InflightPr {
  const unresolvedThreads = pr.reviewThreads.filter((thread) => !thread.isResolved && !thread.isOutdated).length;
  const reviews = pr.reviewThreadsComplete ? "complete" : board.coverage.reviewThreads;
  const queueCoverage =
    board.coverage.metadata === "complete" && board.coverage.timeline === "complete"
      ? "complete"
      : "partial";
  return {
    number: pr.number,
    title: pr.title,
    url: pr.url,
    branch: pr.headBranch,
    base: pr.baseBranch,
    state: pr.state,
    isDraft: pr.draft,
    createdAt: pr.createdAt,
    mergedAt: pr.mergedAt,
    additions: pr.additions ?? 0,
    deletions: pr.deletions ?? 0,
    changedFiles: pr.changedFiles ?? 0,
    stackParent: null,
    stackChildren: [],
    mergeState: pr.mergeState ?? "UNKNOWN",
    unresolvedThreads,
    reviewThreadsComplete: pr.reviewThreadsComplete,
    evidenceCoverage: {
      checks: "unavailable",
      queue: queueCoverage,
      production: "unavailable",
      reviews,
      agents: "unavailable",
    },
    queue: pr.queue
      ? {
          position: pr.queue.position ?? 0,
          state: pr.queue.state,
          etaSeconds: pr.queue.estimatedTimeToMerge,
        }
      : null,
    spans: [],
    markers: mapMarker(pr),
    sessionIds: [],
    needsYou: unresolvedThreads > 0 ? ["review-threads"] : [],
    local: null,
    shippedBy: null,
  };
}

/**
 * Bridges the currently available repository inventory into the original board model.
 * Missing workflow, production and agent evidence stays explicitly unavailable; no fake CI
 * spans, deployment times, agents or calibrated estimates are synthesized.
 */
export function projectRepositoryBoardToInflight(board: RepositoryBoardSnapshot): InflightSnapshot {
  const partial =
    Object.values(board.coverage).some((value) => value !== "complete") ||
    board.issues.length > 0;
  return {
    generatedAt: board.generatedAt,
    windowStart: board.windowStart,
    repo: `${board.repository.owner}/${board.repository.repo}`,
    prs: board.pullRequests.map((pr) => mapPullRequest(pr, board)),
    sessions: [],
    medians: { checks: 0, queue: 0, verify: 0, deploy: 0 },
    p90: { checks: 0, queue: 0, verify: 0, deploy: 0 },
    workflow: [],
    jobDurations: {},
    etaFactor: { checks: 1, queue: 1 },
    etaBand: { checks: 0, queue: 0 },
    sources: {
      githubAt: board.generatedAt,
      localAt: "",
      githubError: partial ? "Some repository evidence is partial." : null,
    },
    accuracy: { live: null, checks: null },
    registry: { builds: {}, live: [], readAt: board.generatedAt },
    evidenceCoverage: {
      checks: "unavailable",
      queue: board.coverage.metadata === "complete" && board.coverage.timeline === "complete" ? "complete" : "partial",
      production: "unavailable",
      reviews: board.coverage.reviewThreads,
      agents: "unavailable",
    },
  };
}
