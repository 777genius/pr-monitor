const MAX_PENDING_RUNS = 128;
export function knownRunKey(item) {
    const run = item.run;
    return JSON.stringify([
        run.repositoryId,
        item.pullRequestNodeId,
        run.workflowId,
        run.id,
        run.attempt,
        item.targetSha,
        item.kind,
    ]);
}
export function retainPendingRuns(previous, board) {
    const admitted = new Set(board.pullRequests.map((pr) => pr.nodeId));
    const cutoff = Date.parse(board.windowStart);
    const now = Date.parse(board.generatedAt);
    return new Map([...(previous ?? [])]
        .filter(([, item]) => admitted.has(item.observation.pullRequestNodeId) &&
        item.observation.run.repositoryId === board.repositoryId &&
        item.observedAt >= cutoff &&
        item.observedAt <= now)
        .toSorted((a, b) => b[1].observedAt - a[1].observedAt)
        .slice(0, MAX_PENDING_RUNS));
}
function observedRuns(pr, ci) {
    const target = pr.state === "merged" ? pr.mergeCommitSha : pr.headSha;
    const primary = ci.runs
        .filter((run) => run.headSha === target?.toLowerCase())
        .map((run) => ({
        pullRequestNodeId: pr.nodeId,
        headRepositoryId: run.headRepositoryId ?? pr.headRepositoryId,
        targetSha: run.headSha,
        kind: pr.state === "merged" ? "verify" : "checks",
        run,
    }));
    const queued = (ci.queue?.runs ?? [])
        .filter((run) => run.headSha === ci.queue?.headSha)
        .map((run) => ({
        pullRequestNodeId: pr.nodeId,
        headRepositoryId: run.headRepositoryId ?? null,
        targetSha: run.headSha,
        kind: "queue",
        run,
    }));
    return [...primary, ...queued];
}
/** Called only after the current PR/queue identity fence admitted these source observations. */
export function rememberPendingRuns(pr, ci, pending, repositoryId) {
    const observedAt = Date.parse(ci.observedAt ?? "");
    if (!Number.isFinite(observedAt)) {
        return;
    }
    for (const item of observedRuns(pr, ci)) {
        if (item.run.repositoryId !== repositoryId) {
            continue;
        }
        const key = knownRunKey(item);
        if (item.run.status === "completed") {
            pending.delete(key);
        }
        else if (item.run.status !== "unknown") {
            pending.set(key, {
                observation: item,
                observedAt,
                checkedAt: pending.get(key)?.checkedAt ?? 0,
            });
        }
    }
    const overflow = [...pending]
        .toSorted((a, b) => b[1].observedAt - a[1].observedAt)
        .slice(MAX_PENDING_RUNS);
    for (const [key] of overflow) {
        pending.delete(key);
    }
}
/** Reconciled completions never enter current-head runs or readiness checks. */
export function rememberReconciledRuns(reconciled, history, pending) {
    for (const item of reconciled) {
        if (item.run.status !== "completed") {
            continue;
        }
        const old = history.get(item.pullRequestNodeId) ?? [];
        const records = new Map(old.map((record) => [knownRunKey(record), record]));
        const key = knownRunKey(item);
        records.set(key, item);
        history.set(item.pullRequestNodeId, [...records.values()]);
        pending.delete(key);
    }
}
export function oldPendingRuns(pr, pending) {
    const target = pr.state === "merged" ? pr.mergeCommitSha : pr.headSha;
    return [...pending]
        .filter(([, item]) => item.observation.pullRequestNodeId === pr.nodeId &&
        item.observation.targetSha !==
            (item.observation.kind === "queue" ? pr.queue?.headCommit?.sha : target))
        .toSorted((a, b) => a[1].checkedAt - b[1].checkedAt)
        .slice(0, 2);
}
//# sourceMappingURL=board-ci-pending.js.map