import { elapsedMs } from "../../domain/durations.js";
function latestRuns(snapshot) {
    const runs = new Map();
    for (const run of snapshot.runs) {
        if (run.headSha !== snapshot.pullRequest.headSha) {
            continue;
        }
        const previous = runs.get(run.id);
        if (!previous || run.attempt > previous.attempt) {
            runs.set(run.id, run);
        }
    }
    return [...runs.values()];
}
function ciState(snapshot) {
    const evidence = [
        ...snapshot.checks.filter((check) => check.headSha === snapshot.pullRequest.headSha),
        ...latestRuns(snapshot),
    ];
    if (snapshot.issues.some((issue) => issue.code === "head_changed")) {
        return "unknown";
    }
    if (evidence.some((item) => item.status === "completed" &&
        (item.conclusion === "failure" ||
            item.conclusion === "timed_out" ||
            item.conclusion === "startup_failure"))) {
        return "failed";
    }
    if (evidence.some((item) => item.status === "in_progress")) {
        return "running";
    }
    if (evidence.some((item) => ["queued", "pending", "waiting", "requested"].includes(item.status))) {
        return "queued";
    }
    if (evidence.some((item) => item.status === "completed" && item.conclusion !== "success")) {
        return "attention";
    }
    if (snapshot.coverage.checks !== "complete" ||
        snapshot.coverage.workflows !== "complete" ||
        evidence.length === 0) {
        return "unknown";
    }
    return evidence.every((item) => item.status === "completed" && item.conclusion === "success")
        ? "passed"
        : "unknown";
}
function reviewState(snapshot) {
    if (snapshot.coverage.reviews !== "complete" ||
        snapshot.issues.some((issue) => issue.code === "head_changed")) {
        return "unknown";
    }
    const latest = new Map();
    for (const review of snapshot.reviews.toSorted((a, b) => (a.submittedAt === null ? 0 : Date.parse(a.submittedAt)) -
        (b.submittedAt === null ? 0 : Date.parse(b.submittedAt)) || a.id - b.id)) {
        if (review.state === "commented" || review.state === "pending") {
            continue;
        }
        latest.set(review.author, review);
    }
    const decisions = [...latest.values()];
    if (decisions.some((review) => review.state === "changes_requested")) {
        return "changes_requested";
    }
    if (decisions.some((review) => review.state === "unknown")) {
        return "unknown";
    }
    return decisions.some((review) => review.state === "approved" && review.commitSha === snapshot.pullRequest.headSha)
        ? "approved"
        : "pending";
}
/** Current observations only. A green CI lane never implies permission to merge. */
export function projectSnapshot(snapshot, now) {
    const pr = snapshot.pullRequest;
    const merge = pr.state === "merged"
        ? "merged"
        : pr.state === "closed"
            ? "closed"
            : pr.draft
                ? "draft"
                : snapshot.merge.mergeable === false
                    ? "conflicts"
                    : ["blocked", "behind", "dirty"].includes(snapshot.merge.state)
                        ? "blocked"
                        : "unknown";
    const freshnessMs = elapsedMs(snapshot.fetchedAt, now);
    return {
        ageMs: elapsedMs(pr.createdAt, now),
        ci: ciState(snapshot),
        review: reviewState(snapshot),
        merge,
        stale: freshnessMs === null ||
            freshnessMs > 120_000 ||
            snapshot.issues.some((issue) => issue.code === "head_changed"),
    };
}
//# sourceMappingURL=project-snapshot.js.map