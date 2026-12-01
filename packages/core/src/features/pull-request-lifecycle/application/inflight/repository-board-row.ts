import type {
  RepositoryBoardPullRequest,
  RepositoryBoardSnapshot,
} from "../models/repository-board.js";
import type { Pr as InflightPr, Marker as InflightMarker } from "./upstream/src/model.js";
import { ciSpans, readyEvidence, workflowReports } from "./repository-board-workflows.js";
import {
  localBranch,
  hasLocalAgentEvidence,
  localAgentCoverage,
} from "./repository-board-local.js";
import { localMarkers } from "./repository-board-markers.js";
import { localEventSpans } from "./repository-board-local-spans.js";
import { hasText } from "./upstream/src/lib/text.js";

function pullRequestChecks(pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot) {
  const checks =
    pr.state === "open" && !(pr.ci?.stale === true)
      ? (pr.ci?.checks ?? []).filter(
          (check) => check.headSha.toLowerCase() === pr.headSha.toLowerCase(),
        )
      : [];
  const reports = workflowReports(pr, board);
  const checkFailureNames = [
    ...new Set([
      ...checks
        .filter(
          (check) =>
            check.status === "completed" &&
            ["failure", "timed_out", "startup_failure"].includes(check.conclusion ?? ""),
        )
        .map((check) => check.name),
      ...reports
        .filter(
          (run) =>
            run.kind === "checks" &&
            run.status === "completed" &&
            ["failure", "timed_out", "startup_failure"].includes(run.conclusion ?? ""),
        )
        .map((run) => run.label),
    ]),
  ];
  const checkPending = [...checks, ...reports.filter((run) => run.kind === "checks")].some(
    (check) => ["queued", "pending", "waiting", "requested", "in_progress"].includes(check.status),
  );
  return { checkFailureNames, checkPending, workflowReports: reports };
}

function pullRequestMetadata(
  pr: RepositoryBoardPullRequest,
): Pick<
  InflightPr,
  | "number"
  | "title"
  | "url"
  | "branch"
  | "base"
  | "state"
  | "isDraft"
  | "createdAt"
  | "mergedAt"
  | "additions"
  | "deletions"
  | "changedFiles"
  | "stackParent"
  | "stackChildren"
  | "mergeState"
> {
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
  };
}

function deploymentReports(
  pr: RepositoryBoardPullRequest,
): NonNullable<InflightPr["deploymentReports"]> {
  return pr.state === "merged" && !(pr.ci?.stale === true)
    ? (pr.ci?.deployments?.items ?? [])
        .filter((item) => item.sha.toLowerCase() === pr.mergeCommitSha?.toLowerCase())
        .map((item) => {
          const latest = item.coverage === "complete" ? item.statuses[0] : undefined;
          return {
            id: item.id,
            environment: item.environment,
            state: latest?.state ?? "unknown",
            at: latest?.createdAt ?? null,
          };
        })
    : [];
}

function mapMarker(pr: RepositoryBoardPullRequest): InflightMarker[] {
  const markers: InflightMarker[] = [
    { kind: "opened", at: pr.createdAt, label: "Opened", ok: true },
  ];
  for (const event of pr.timeline) {
    if (event.kind === "enqueued") {
      markers.push({
        kind: "enqueued",
        at: event.createdAt,
        label: "Added to merge queue",
        ok: true,
      });
    } else if (event.kind === "ejected") {
      markers.push({
        kind: "ejected",
        at: event.createdAt,
        label: event.reason ?? "Removed from merge queue",
        ok: false,
      });
    } else if (event.kind === "merged") {
      markers.push({ kind: "merged", at: event.createdAt, label: "Merged", ok: true });
    } else if (
      (event.kind === "commit" || event.kind === "head-updated") &&
      hasText(event.commitSha)
    ) {
      markers.push({
        kind: "commit",
        at: event.createdAt,
        label: event.commitSha.slice(0, 7),
        ok: true,
      });
    }
  }
  if (hasText(pr.mergedAt) && !markers.some((marker) => marker.kind === "merged")) {
    markers.push({ kind: "merged", at: pr.mergedAt, label: "Merged", ok: true });
  }
  return markers.toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** A ready row is an observation of provider policy and complete current checks, not permission to merge.
 * No elapsed ready interval is invented when a status provider supplies no completion timestamp.
 */

export function mapPullRequest(
  pr: RepositoryBoardPullRequest,
  board: RepositoryBoardSnapshot,
): InflightPr {
  const unresolvedThreads = pr.reviewThreads.filter(
    (thread) => !thread.isResolved && !thread.isOutdated,
  ).length;
  const checkDetails = pullRequestChecks(pr, board);
  const reviews = pr.reviewThreadsComplete ? "complete" : board.coverage.reviewThreads;
  const localEvents = localMarkers(pr, board);
  const spans = [
    ...ciSpans(pr, board),
    ...localEventSpans(localEvents, board.generatedAt),
  ].toSorted((left, right) => Date.parse(left.start) - Date.parse(right.start));
  const readiness = readyEvidence(pr, board, spans);
  const queueCoverage =
    board.coverage.metadata === "complete" && board.coverage.timeline === "complete"
      ? "complete"
      : "partial";
  return {
    ...pullRequestMetadata(pr),
    unresolvedThreads,
    reviewThreadsComplete: pr.reviewThreadsComplete,
    evidenceCoverage: {
      // Required-check applicability still needs policy evidence; never infer readiness from an observed green subset.
      checks: readiness.ready
        ? "complete"
        : pr.ci &&
            (pr.ci.coverage !== "unavailable" ||
              (pr.ci.checksCoverage && pr.ci.checksCoverage !== "unavailable"))
          ? "partial"
          : "unavailable",
      queue: queueCoverage,
      production: "unavailable",
      reviews,
      agents: localAgentCoverage(board, hasLocalAgentEvidence(board)),
    },
    ...checkDetails,
    deploymentReports: deploymentReports(pr),
    queue: pr.queue
      ? {
          position: pr.queue.position ?? 0,
          state: pr.queue.state,
          etaSeconds: pr.queue.estimatedTimeToMerge,
        }
      : null,
    spans,
    markers: [...mapMarker(pr), ...localEvents].toSorted(
      (a, b) => Date.parse(a.at) - Date.parse(b.at),
    ),
    sessionIds: [],
    needsYou: readiness.ready
      ? ["ready-to-merge"]
      : unresolvedThreads > 0
        ? ["review-threads"]
        : [],
    local: localBranch(pr, board),
    shippedBy: null,
  };
}
