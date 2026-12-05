import { mapPullRequest } from "./repository-board-row.js";
import { projectStacks } from "./repository-board-stacks.js";
import { hasLocalAgentEvidence, localAgentCoverage, latestLocalObservationAt, } from "./repository-board-local.js";
import { projectLocalSessions } from "./repository-board-sessions.js";
import { projectProduction } from "./production-projection.js";
import { projectShipping } from "./shipping-projection.js";
import { projectStageHistory } from "./stage-history-projection.js";
import { applyHistory } from "./calibration-projection.js";
/**
 * Bridges the currently available repository inventory into the original board model.
 * Missing workflow, production and agent evidence stays explicitly unavailable; no fake CI
 * spans, deployment times, agents or calibrated estimates are synthesized.
 */
export function projectRepositoryBoardToInflight(board) {
    const providerCoverage = [
        board.coverage.openPullRequests,
        board.coverage.historyPullRequests,
        board.coverage.metadata,
        board.coverage.reviewThreads,
        board.coverage.timeline,
    ];
    const partial = providerCoverage.some((value) => value !== "complete") || board.issues.length > 0;
    const prs = board.pullRequests.map((pr) => mapPullRequest(pr, board));
    projectStacks(board, prs);
    projectShipping(board, prs);
    const sessions = projectLocalSessions(board, prs);
    const registry = projectProduction(board, prs);
    const history = projectStageHistory(board);
    const estimates = applyHistory(prs, history, board.generatedAt);
    return {
        generatedAt: board.generatedAt,
        windowStart: board.windowStart,
        repo: `${board.repository.owner}/${board.repository.repo}`,
        prs,
        sessions,
        medians: history.medians,
        p90: history.p90,
        stageHistory: history.evidence,
        workflow: [],
        jobDurations: {},
        ...estimates,
        sources: {
            githubAt: board.githubObservedAt ?? board.generatedAt,
            localAt: latestLocalObservationAt(board),
            githubError: partial ? "Some repository evidence is partial." : null,
        },
        accuracy: { live: null, checks: null },
        registry,
        evidenceCoverage: {
            checks: board.pullRequests.some((pr) => pr.ci !== undefined && pr.ci.coverage !== "unavailable")
                ? "partial"
                : "unavailable",
            queue: board.coverage.metadata === "complete" && board.coverage.timeline === "complete"
                ? "complete"
                : "partial",
            production: board.production && registry.live.length ? "partial" : "unavailable",
            reviews: board.coverage.reviewThreads,
            agents: localAgentCoverage(board, hasLocalAgentEvidence(board)),
        },
    };
}
//# sourceMappingURL=repository-board-projection.js.map