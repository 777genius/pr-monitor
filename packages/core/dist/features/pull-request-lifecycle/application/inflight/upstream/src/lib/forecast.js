import { hasText } from "./text.js";
import { buildFlow, estimateEnd } from "./flow.js";
import { runningSpan, awaitingMasterRun } from "./span-selection.js";
import { MEDIAN_OF } from "./stage.js";
import { ms } from "./time.js";
function hasShippingHistory(snap) {
    const { medians } = snap;
    return !(medians.queue <= 0 || medians.verify <= 0 || medians.deploy <= 0);
}
function knownQueuePosition(pr) {
    const position = pr.queue?.position;
    return typeof position === "number" && Number.isSafeInteger(position) && position > 0
        ? position
        : null;
}
function confirmedQueuePrefix(prs) {
    const positions = new Map();
    for (const pr of prs) {
        const position = knownQueuePosition(pr);
        if (position !== null) {
            positions.set(position, positions.has(position) ? null : pr);
        }
    }
    const confirmed = [];
    for (let position = 1; position <= positions.size; position++) {
        const pr = positions.get(position);
        if (!pr) {
            break;
        }
        confirmed.push(pr);
    }
    return confirmed;
}
function stageStatistics(span, snap, key) {
    if (span.historyKey !== undefined) {
        return {
            median: span.stageHistory?.medianSeconds ?? 0,
            p90: span.stageHistory?.p90Seconds ?? 0,
            factor: span.calibration?.factor ?? 1,
        };
    }
    return {
        median: snap.medians[key],
        p90: snap.p90[key],
        factor: span.kind === "checks" || span.kind === "queue" ? snap.etaFactor[span.kind] : 1,
    };
}
function hasForecastEvidence(pr, live, snap) {
    if (pr.evidenceCoverage?.checks === "unavailable" && live?.kind === "checks") {
        return false;
    }
    if (pr.evidenceCoverage?.queue === "unavailable" && (live?.kind === "queue" || pr.queue)) {
        return false;
    }
    if (pr.evidenceCoverage &&
        pr.evidenceCoverage.production !== "complete" &&
        (pr.state === "merged" || live?.kind === "verify" || live?.kind === "deploy")) {
        return false;
    }
    if (pr.queue && (!hasShippingHistory(snap) || !confirmedQueuePrefix(snap.prs).includes(pr))) {
        return false;
    }
    return true;
}
function pendingForecast(pr, now, snap) {
    const none = { segments: [], landsAt: null, overdueBy: 0, overrunning: [] };
    const verifyMs = snap.medians.verify * 1000;
    const deployMs = snap.medians.deploy * 1000;
    if (awaitingMasterRun(pr, now) && hasText(pr.mergedAt)) {
        const verifyEnd = Math.max(now + 60_000, ms(pr.mergedAt) + verifyMs);
        return {
            segments: [
                { kind: "verify", start: now, end: verifyEnd, overdue: false },
                { kind: "deploy", start: verifyEnd, end: verifyEnd + deployMs, overdue: false },
            ],
            landsAt: verifyEnd + deployMs,
            overdueBy: 0,
            overrunning: [],
        };
    }
    // Passed its queue run and waits for the entries ahead; the queue pass sets when.
    if (pr.queue) {
        return {
            segments: [{ kind: "queue", start: now, end: now, overdue: false }],
            landsAt: now + verifyMs + deployMs,
            overdueBy: 0,
            overrunning: [],
        };
    }
    return none;
}
export function forecast(pr, now, snap) {
    const none = { segments: [], landsAt: null, overdueBy: 0, overrunning: [] };
    const live = runningSpan(pr);
    const { medians } = snap;
    const verifyMs = medians.verify * 1000;
    const deployMs = medians.deploy * 1000;
    if (!hasForecastEvidence(pr, live, snap)) {
        return none;
    }
    if (!live) {
        return pendingForecast(pr, now, snap);
    }
    const key = MEDIAN_OF[live.kind];
    if (!key) {
        return none;
    }
    const elapsed = now - ms(live.start);
    const est = (live.lanes?.length ?? 0) > 0
        ? estimateEnd(buildFlow(live, snap.workflow, snap.jobDurations, now), now)
        : null;
    // The job-graph estimate, stretched by the factor that made last window's estimates for this stage unbiased.
    const statistics = stageStatistics(live, snap, key);
    const end = est
        ? now + (est.end - now) * statistics.factor
        : Math.max(ms(live.start) + statistics.median * 1000, now + 60_000);
    const overdueBy = statistics.p90 > 0 ? Math.max(0, elapsed - statistics.p90 * 1000) : 0;
    // Red means the stage as a whole is slower than 9 in 10 recent runs, not that one job is a little long.
    const overdue = overdueBy > 0;
    const segments = [{ kind: live.kind, start: now, end, overdue }];
    let cursor = end;
    const after = {
        queue: ["verify", "deploy"],
        verify: ["deploy"],
    };
    for (const next of after[live.kind] ?? []) {
        const d = next === "verify" ? verifyMs : deployMs;
        segments.push({ kind: next, start: cursor, end: cursor + d, overdue: false });
        cursor += d;
    }
    return {
        segments,
        landsAt: live.kind === "checks" ? null : cursor,
        overdueBy,
        overrunning: est?.overrunning ?? [],
    };
}
export function applyQueueOrder(rows, now, snap) {
    if (snap.medians.queue <= 0 || snap.medians.verify <= 0 || snap.medians.deploy <= 0) {
        return;
    }
    const confirmed = new Set(confirmedQueuePrefix(snap.prs));
    const queued = rows
        .filter((r) => confirmed.has(r.pr))
        .toSorted((a, b) => a.pr.queue.position - b.pr.queue.position);
    const building = queued.filter((r) => r.pr.queue.state !== "QUEUED").length;
    const queueRunMs = snap.medians.queue * 1000;
    const verify = snap.medians.verify * 1000;
    const deploy = snap.medians.deploy * 1000;
    const mergeAt = [];
    queued.forEach((r, i) => {
        const waiting = r.pr.queue.state === "QUEUED";
        const slotFrees = waiting && building > 0 && i - building >= 0 ? (mergeAt[i - building] ?? now) : now;
        const own = waiting
            ? Math.max(now, slotFrees) + queueRunMs
            : (r.forecast.segments.find((s) => s.kind === "queue")?.end ?? now);
        mergeAt[i] = Math.max(own, i ? (mergeAt[i - 1] ?? now) : now);
        const overdue = r.forecast.segments[0]?.overdue ?? false;
        r.forecast = {
            segments: [
                { kind: "queue", start: now, end: mergeAt[i], overdue },
                { kind: "verify", start: mergeAt[i], end: mergeAt[i] + verify, overdue: false },
                {
                    kind: "deploy",
                    start: mergeAt[i] + verify,
                    end: mergeAt[i] + verify + deploy,
                    overdue: false,
                },
            ],
            landsAt: mergeAt[i] + verify + deploy,
            overdueBy: r.forecast.overdueBy,
            overrunning: r.forecast.overrunning,
        };
        r.queueAhead = i ? (queued[i - 1]?.pr.number ?? null) : null;
    });
}
//# sourceMappingURL=forecast.js.map