import { mapCheck, mapStatus } from "./mapping.js";
import { readPages } from "./pagination.js";
import { InvalidResponse } from "./validation.js";
export function latestChecks(checks) {
    const result = new Map();
    for (const check of checks) {
        const key = check.source === "check" ? check.id : check.context;
        if (!result.has(key)) {
            result.set(key, check);
        }
    }
    return [...result.values()];
}
export async function collectChecks(prefix, head, context) {
    const [checks, statuses] = await Promise.all([
        readPages({
            section: "checks",
            path: `${prefix}/commits/${head}/check-runs?filter=latest`,
            key: "check_runs",
            map: (value) => {
                const check = mapCheck(value);
                if (check.headSha !== head.toLowerCase()) {
                    throw new InvalidResponse();
                }
                return check;
            },
        }, context),
        readPages({
            section: "checks",
            path: `${prefix}/commits/${head}/statuses`,
            map: (value) => mapStatus(value, head),
        }, context),
    ]);
    return { checks, statuses };
}
export function checksCoverage(sources) {
    if (sources.checks.coverage === "complete" && sources.statuses.coverage === "complete") {
        return "complete";
    }
    return sources.checks.coverage === "unavailable" && sources.statuses.coverage === "unavailable"
        ? "unavailable"
        : "partial";
}
//# sourceMappingURL=commit-checks.js.map