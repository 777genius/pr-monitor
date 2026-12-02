import { readPages, truncated } from "./pagination.js";
import { integer, InvalidResponse, record, sha, string, timestamp } from "./validation.js";
const states = new Set([
    "error",
    "failure",
    "inactive",
    "in_progress",
    "queued",
    "pending",
    "success",
]);
function mapDeployment(value, expected) {
    const row = record(value);
    const commit = sha(row.sha);
    if (commit !== expected.toLowerCase()) {
        throw new InvalidResponse();
    }
    return {
        id: integer(row.id),
        sha: commit,
        environment: string(row.environment, 256),
        createdAt: timestamp(row.created_at),
    };
}
function mapStatus(value) {
    const row = record(value);
    return {
        id: integer(row.id),
        state: typeof row.state === "string" && states.has(row.state)
            ? row.state
            : "unknown",
        createdAt: timestamp(row.created_at),
    };
}
/** Read only deployment records for the verified merge commit. No environment is assumed to be production. */
export async function readMergeDeployments(prefix, commit, mergedAt, context) {
    const deployments = await readPages({
        section: "deployments",
        path: prefix + "/deployments?sha=" + sha(commit),
        map: (value) => mapDeployment(value, commit),
    }, context);
    const candidates = [
        ...new Map(deployments.items
            .filter((item) => Date.parse(item.createdAt) >= Date.parse(mergedAt))
            .map((item) => [item.id, item])).values(),
    ];
    const issues = [...deployments.issues];
    let coverage = deployments.coverage;
    if (candidates.length > 3) {
        coverage = "partial";
        issues.push(truncated("deployments"));
    }
    const items = [];
    for (const candidate of candidates.slice(0, 3)) {
        const statuses = await readPages({
            section: "deployments",
            path: prefix + "/deployments/" + candidate.id + "/statuses",
            map: mapStatus,
        }, context);
        issues.push(...statuses.issues);
        if (statuses.coverage !== "complete") {
            coverage = "partial";
        }
        const unique = [...new Map(statuses.items.map((item) => [item.id, item])).values()].toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id);
        items.push({ ...candidate, statuses: unique, coverage: statuses.coverage });
    }
    return { items, coverage, issues };
}
//# sourceMappingURL=deployment-evidence.js.map