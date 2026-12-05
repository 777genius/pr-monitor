import { ACCURACY_ALGORITHM, MAX_ESTIMATES, RECORD_EVERY_MS, SCORE_WINDOW_MS, } from "./accuracy-types.js";
const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const time = (value) => typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 8_640_000_000_000_000;
const text = (value, limit) => typeof value === "string" &&
    value.length > 0 &&
    value.length <= limit &&
    !value.includes("\0") &&
    !value.includes("\r") &&
    !value.includes("\n");
const optionalText = (value, limit) => value === null || text(value, limit);
function timing(value) {
    if (!time(value.at) ||
        !time(value.effectiveAt) ||
        !time(value.displayedAt) ||
        !time(value.predicted)) {
        return null;
    }
    if (value.at !== value.displayedAt ||
        value.effectiveAt > value.at ||
        value.predicted < value.effectiveAt) {
        return null;
    }
    return {
        at: value.at,
        effectiveAt: value.effectiveAt,
        displayedAt: value.displayedAt,
        predicted: value.predicted,
    };
}
function estimate(value) {
    if (!object(value) || (value.kind !== "checks" && value.kind !== "live")) {
        return null;
    }
    if (!text(value.key, 4096) || !text(value.repositoryId, 512) || !text(value.generation, 128)) {
        return null;
    }
    if (!text(value.headSha, 64) || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(value.headSha)) {
        return null;
    }
    if (!optionalText(value.runKey, 2048) || !optionalText(value.target, 512)) {
        return null;
    }
    if (value.algorithm !== ACCURACY_ALGORITHM ||
        !Number.isSafeInteger(value.pr) ||
        Number(value.pr) <= 0) {
        return null;
    }
    const times = timing(value);
    if (times === null) {
        return null;
    }
    if ((value.kind === "checks" && value.runKey === null) ||
        (value.kind === "live" && value.target === null)) {
        return null;
    }
    return {
        kind: value.kind,
        key: value.key,
        repositoryId: value.repositoryId,
        headSha: value.headSha,
        generation: value.generation,
        algorithm: value.algorithm,
        runKey: value.runKey,
        target: value.target,
        pr: Number(value.pr),
        ...times,
    };
}
function scoredEstimate(value) {
    const parsed = estimate(value);
    return parsed && object(value) && time(value.actual) && value.actual >= parsed.at
        ? { ...parsed, actual: value.actual }
        : null;
}
function samples(value) {
    if (!Array.isArray(value) || value.length > MAX_ESTIMATES) {
        return null;
    }
    const result = [];
    for (const item of value) {
        if (!object(item) || !text(item.key, 4096) || !time(item.at)) {
            return null;
        }
        result.push({ key: item.key, at: item.at });
    }
    return result;
}
function entries(value, parse) {
    if (!Array.isArray(value) || value.length > MAX_ESTIMATES) {
        return null;
    }
    const parsed = [];
    const seen = new Set();
    for (const item of value) {
        const entry = parse(item);
        if (!entry) {
            return null;
        }
        const identity = JSON.stringify([entry.key, entry.at]);
        if (!seen.has(identity)) {
            parsed.push(entry);
            seen.add(identity);
        }
    }
    return parsed;
}
/** Strict whitelist and bounds: no persisted provider body or transcript can be restored. */
export function parseLog(value, now) {
    if (!object(value) || value.version !== 1 || !time(value.lastWallAt) || !time(now)) {
        return null;
    }
    const open = entries(value.open, estimate);
    const scored = entries(value.scored, scoredEstimate);
    const sampled = samples(value.sampled);
    if (!open || !scored || !sampled) {
        return null;
    }
    const resolved = new Set(scored.map((entry) => JSON.stringify([entry.key, entry.at])));
    return {
        version: 1,
        lastWallAt: value.lastWallAt,
        open: open.filter((entry) => now - entry.at < SCORE_WINDOW_MS && !resolved.has(JSON.stringify([entry.key, entry.at]))),
        scored: scored.filter((entry) => now - entry.actual < SCORE_WINDOW_MS),
        sampled: sampled.filter((entry) => now - entry.at < RECORD_EVERY_MS),
    };
}
//# sourceMappingURL=accuracy-log.js.map