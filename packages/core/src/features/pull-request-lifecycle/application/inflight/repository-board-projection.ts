import { mapPullRequest } from "./repository-board-row.js";
import { projectStacks } from "./repository-board-stacks.js";
import {
  hasLocalAgentEvidence,
  localAgentCoverage,
  latestLocalObservationAt,
} from "./repository-board-local.js";
import { projectLocalSessions } from "./repository-board-sessions.js";
import { hasText } from "./upstream/src/lib/text.js";
import type { RepositoryBoardSnapshot } from "../models/repository-board.js";
import { projectProduction } from "./production-projection.js";
import { comparableJobHistory, historyForSpan } from "./upstream/src/lib/history.js";
import type { Snapshot as InflightSnapshot } from "./upstream/src/model.js";

/**
 * Bridges the currently available repository inventory into the original board model.
 * Missing workflow, production and agent evidence stays explicitly unavailable; no fake CI
 * spans, deployment times, agents or calibrated estimates are synthesized.
 */
export function projectRepositoryBoardToInflight(board: RepositoryBoardSnapshot): InflightSnapshot {
  const partial =
    Object.values(board.coverage).some((value) => value !== "complete") || board.issues.length > 0;
  const prs = board.pullRequests.map((pr) => mapPullRequest(pr, board));
  projectStacks(board, prs);
  const sessions = projectLocalSessions(board, prs);
  const registry = projectProduction(board, prs);
  const history = comparableJobHistory(prs, Date.parse(board.generatedAt));
  for (const pr of prs) {
    for (const span of pr.spans) {
      if (!hasText(span.end)) {
        span.jobHistory = historyForSpan(span, history);
      }
    }
  }
  return {
    generatedAt: board.generatedAt,
    windowStart: board.windowStart,
    repo: `${board.repository.owner}/${board.repository.repo}`,
    prs,
    sessions,
    medians: { checks: 0, queue: 0, verify: 0, deploy: 0 },
    p90: { checks: 0, queue: 0, verify: 0, deploy: 0 },
    workflow: [],
    jobDurations: {},
    etaFactor: { checks: 1, queue: 1 },
    etaBand: { checks: 0, queue: 0 },
    sources: {
      githubAt: board.githubObservedAt ?? board.generatedAt,
      localAt: latestLocalObservationAt(board),
      githubError: partial ? "Some repository evidence is partial." : null,
    },
    accuracy: { live: null, checks: null },
    registry,
    evidenceCoverage: {
      checks: board.pullRequests.some(
        (pr) => pr.ci !== undefined && pr.ci.coverage !== "unavailable",
      )
        ? "partial"
        : "unavailable",
      queue:
        board.coverage.metadata === "complete" && board.coverage.timeline === "complete"
          ? "complete"
          : "partial",
      production: board.production && registry.live.length ? "partial" : "unavailable",
      reviews: board.coverage.reviewThreads,
      agents: localAgentCoverage(board, hasLocalAgentEvidence(board)),
    },
  };
}
