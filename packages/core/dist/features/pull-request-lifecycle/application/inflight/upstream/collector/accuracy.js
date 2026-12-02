import { buildRows, runningSpan } from "../src/lib/derive.js";
import { hasText } from "../src/lib/text.js";
import { githubCurrent, isDisplayedProjection, outcomeOf, projectionOf, } from "./accuracy-evidence.js";
import { MAX_ESTIMATES, RECORD_EVERY_MS, SCORE_WINDOW_MS } from "./accuracy-types.js";
/** Pure collector/accuracy.ts adaptation; persistence/display authority belong to the host. */
export const emptyLog = () => ({
    version: 1,
    lastWallAt: 0,
    open: [],
    scored: [],
    sampled: [],
});
function estimateFor(pr, projection, display, value) {
    const source = projection.frame.board.pullRequests.find((item) => item.number === pr.number);
    if (!source || source.ci?.stale === true || !hasText(source.headSha)) {
        return null;
    }
    const repositoryId = projection.frame.board.repositoryId;
    const headSha = source.headSha.toLowerCase();
    const target = value.kind === "live" ? (projection.frame.target?.key ?? null) : null;
    if (value.kind === "live" && target === null) {
        return null;
    }
    const key = JSON.stringify([
        repositoryId,
        pr.number,
        headSha,
        value.kind,
        value.runKey,
        target,
        display.algorithm,
    ]);
    const { generation, effectiveAt, algorithm, displayedAt } = display;
    return {
        generation,
        effectiveAt,
        algorithm,
        displayedAt,
        ...value,
        key,
        repositoryId,
        headSha,
        target,
        pr: pr.number,
        at: displayedAt,
    };
}
/** Record the same buildRows output and effective clock used by the mounted board. */
function record(log, projection, display) {
    if (!githubCurrent(projection.snapshot, display.displayedAt)) {
        return [];
    }
    const last = new Map(log.sampled.map((item) => [item.key, item.at]));
    const recorded = [];
    const add = (estimate) => {
        if (!estimate || !Number.isFinite(estimate.predicted)) {
            return;
        }
        const previous = last.get(estimate.key);
        if (previous !== undefined && estimate.at - previous < RECORD_EVERY_MS) {
            return;
        }
        last.set(estimate.key, estimate.at);
        recorded.push(estimate);
    };
    for (const { pr, forecast } of buildRows(projection.snapshot, projection.frame.effectiveAt)) {
        if (!display.prs.includes(pr.number)) {
            continue;
        }
        const run = runningSpan(pr);
        if (forecast.landsAt !== null) {
            add(estimateFor(pr, projection, display, {
                kind: "live",
                predicted: forecast.landsAt,
                runKey: run?.id ?? null,
            }));
        }
        const first = forecast.segments[0];
        if (run?.kind === "checks" && hasText(run.id) && first?.kind === "checks") {
            add(estimateFor(pr, projection, display, {
                kind: "checks",
                predicted: first.end,
                runKey: run.id,
            }));
        }
    }
    return recorded;
}
function resolve(log, projection) {
    const open = [];
    const scored = [...log.scored];
    for (const estimate of log.open) {
        if (projection.now - estimate.at >= SCORE_WINDOW_MS) {
            continue;
        }
        const outcome = outcomeOf(estimate, projection);
        if (typeof outcome === "number") {
            scored.push({ ...estimate, actual: outcome });
        }
        else if (outcome === "pending") {
            open.push(estimate);
        }
    }
    return {
        open,
        scored: scored
            .filter((item) => projection.now - item.actual < SCORE_WINDOW_MS)
            .slice(-MAX_ESTIMATES),
    };
}
const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
/** Original nearest-rank median/p90 and signed median bias; no samples stays null. */
function score(log, kind, projection) {
    const { frame, now } = projection;
    const mine = log.scored.filter((item) => item.kind === kind &&
        item.actual <= now &&
        item.repositoryId === frame.board.repositoryId &&
        item.algorithm === frame.algorithm &&
        (kind !== "live" || item.target === frame.target?.key));
    if (!mine.length) {
        return null;
    }
    const errors = mine.map((item) => (item.actual - item.predicted) / 1000);
    const abs = errors.map(Math.abs).toSorted((a, b) => a - b);
    return {
        estimates: mine.length,
        prs: new Set(mine.map((item) => item.pr)).size,
        medianAbsSec: quantile(abs, 0.5),
        p90AbsSec: quantile(abs, 0.9),
        biasSec: quantile(errors.toSorted((a, b) => a - b), 0.5),
    };
}
export function track(log, frame, now, displayed) {
    const projection = projectionOf(frame, now);
    if (!projection) {
        return { log, accuracy: { live: null, checks: null } };
    }
    const resolved = resolve(log, projection);
    const valid = displayed !== undefined &&
        now >= log.lastWallAt &&
        isDisplayedProjection(displayed, frame, now);
    // Expiry is evaluated at the acknowledged rendering clock, exactly as the UI does.
    const visible = valid ? projectionOf(frame, displayed.displayedAt) : null;
    const recorded = visible && displayed ? record(log, visible, displayed) : [];
    const next = {
        version: 1,
        lastWallAt: Math.max(log.lastWallAt, now),
        open: [...resolved.open, ...recorded].slice(-MAX_ESTIMATES),
        scored: resolved.scored,
        sampled: [
            ...log.sampled.filter((item) => now - item.at < RECORD_EVERY_MS),
            ...recorded.map(({ key, at }) => ({ key, at })),
        ].slice(-MAX_ESTIMATES),
    };
    return {
        log: next,
        accuracy: { live: score(next, "live", projection), checks: score(next, "checks", projection) },
    };
}
//# sourceMappingURL=accuracy.js.map