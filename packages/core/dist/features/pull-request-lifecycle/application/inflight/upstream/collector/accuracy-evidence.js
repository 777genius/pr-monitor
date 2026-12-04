import { expireProductionObservation } from "../../production-projection.js";
import { projectRepositoryBoardToInflight } from "../../repository-board-projection.js";
import { selectShippingRun, shippingDeploymentAt } from "../../shipping-evidence.js";
import { hasText } from "../src/lib/text.js";
import { ACCURACY_ALGORITHM, GITHUB_STALE_MS } from "./accuracy-types.js";
export function projectionOf(frame, now) {
    if (frame.algorithm !== ACCURACY_ALGORITHM ||
        !hasText(frame.generation) ||
        !Number.isFinite(now) ||
        !Number.isFinite(frame.effectiveAt) ||
        frame.effectiveAt > now ||
        Date.parse(frame.board.generatedAt) !== frame.effectiveAt) {
        return null;
    }
    const snapshot = expireProductionObservation(projectRepositoryBoardToInflight(frame.board), now);
    return { frame, snapshot, now };
}
export function githubCurrent(snap, now) {
    const at = Date.parse(snap.sources.githubAt);
    return Number.isFinite(now) && at > 0 && at <= now && now - at <= GITHUB_STALE_MS;
}
export function isDisplayedProjection(value, frame, now) {
    return (value.generation === frame.generation &&
        value.algorithm === frame.algorithm &&
        value.effectiveAt === frame.effectiveAt &&
        Number.isFinite(value.displayedAt) &&
        value.displayedAt >= frame.effectiveAt &&
        value.displayedAt <= now &&
        now - value.displayedAt <= 15_000);
}
function invalidated(estimate, source, pr) {
    const after = (at) => Date.parse(at) >= estimate.at;
    return (source.headSha.toLowerCase() !== estimate.headSha ||
        pr.state === "closed" ||
        pr.markers.some((marker) => marker.kind === "ejected" && after(marker.at)) ||
        pr.spans.some((span) => span.outcome === "failure" && hasText(span.end) && after(span.end)));
}
function checksOutcome(estimate, pr) {
    const run = pr.spans.find((span) => span.id === estimate.runKey);
    if (!run || !hasText(run.end)) {
        return "pending";
    }
    const actual = Date.parse(run.end);
    return run.outcome === "success" && actual >= estimate.at ? actual : "void";
}
function liveOutcome(estimate, source, projection) {
    const target = projection.frame.target;
    if (!target || source.state !== "merged" || !hasText(source.mergeCommitSha)) {
        return "pending";
    }
    const shippedAt = shippingDeploymentAt(projection.frame.board, source, target.environment);
    if (shippedAt !== null && shippedAt >= estimate.at && shippedAt <= projection.now) {
        return shippedAt;
    }
    const shipper = selectShippingRun(projection.frame.board, source, target.environment)?.selected;
    if (shipper && shipper.run.headSha !== source.mergeCommitSha) {
        return "pending";
    }
    if (source.ci?.stale === true) {
        return "pending";
    }
    const matches = (source.ci?.deployments?.items ?? []).filter((deployment) => deployment.environment === target.environment &&
        deployment.coverage === "complete" &&
        deployment.sha.toLowerCase() === source.mergeCommitSha?.toLowerCase());
    const actual = matches.flatMap((deployment) => deployment.statuses.flatMap((status) => {
        const at = Date.parse(status.createdAt);
        return status.state === "success" &&
            Number.isFinite(at) &&
            at >= estimate.at &&
            at <= projection.now
            ? [at]
            : [];
    }));
    return actual.length > 0 ? Math.min(...actual) : "pending";
}
/** Resolve exact native evidence with the upstream success/void/pending distinction. */
export function outcomeOf(estimate, projection) {
    const { frame, snapshot } = projection;
    if (estimate.repositoryId !== frame.board.repositoryId ||
        estimate.algorithm !== frame.algorithm) {
        return "void";
    }
    if (estimate.kind === "live" && estimate.target !== frame.target?.key) {
        return "void";
    }
    const source = frame.board.pullRequests.find((pr) => pr.number === estimate.pr);
    const pr = snapshot.prs.find((item) => item.number === estimate.pr);
    // Partial inventory cannot prove that a private PR closed or disappeared.
    if (!source || !pr) {
        return "pending";
    }
    if (invalidated(estimate, source, pr)) {
        return "void";
    }
    if (source.ci?.stale === true && estimate.kind === "checks") {
        return "pending";
    }
    return estimate.kind === "checks"
        ? checksOutcome(estimate, pr)
        : liveOutcome(estimate, source, projection);
}
//# sourceMappingURL=accuracy-evidence.js.map