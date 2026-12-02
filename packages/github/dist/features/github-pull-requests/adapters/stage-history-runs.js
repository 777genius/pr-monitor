import { mapRun, mapJob } from "./mapping.js";
import { issueFor, readPages } from "./pagination.js";
import { readHistoricalDefinition } from "./workflow-definition.js";
import { hasText, InvalidResponse } from "./validation.js";
import { readPullRequestDefinitions, workflowRunKey } from "./workflow-run-file.js";
export function eligibleHistoryRun(run, slice) {
    const { board, policy } = slice.input;
    const created = Date.parse(run.createdAt);
    if (run.repositoryId !== board.repositoryId ||
        run.attempt !== 1 ||
        run.status !== "completed" ||
        run.conclusion !== "success" ||
        !Number.isFinite(created) ||
        created < Date.parse(slice.cache.windowStart) ||
        created > Date.parse(slice.cache.windowEnd)) {
        return false;
    }
    if (run.event === "pull_request") {
        return true;
    }
    if (run.headRepositoryId !== board.repositoryId) {
        return false;
    }
    if (run.event === "merge_group") {
        return true;
    }
    return (run.event === "push" &&
        run.headBranch === board.defaultBranch &&
        run.workflowId === policy.deployment?.workflowId);
}
function completeTiming(run, end) {
    const start = hasText(run.startedAt) ? Date.parse(run.startedAt) : NaN;
    if (!Number.isFinite(start) ||
        start < Date.parse(run.createdAt) ||
        start > end ||
        run.jobsCoverage !== "complete" ||
        run.jobs.length === 0) {
        return false;
    }
    const active = run.jobs.filter((job) => job.conclusion !== "skipped");
    return (active.length > 0 &&
        run.jobs.every((job) => job.status === "completed") &&
        active.every((job) => {
            const first = hasText(job.startedAt) ? Date.parse(job.startedAt) : NaN;
            const last = hasText(job.completedAt) ? Date.parse(job.completedAt) : NaN;
            return (job.conclusion === "success" &&
                Number.isFinite(first) &&
                Number.isFinite(last) &&
                first >= start &&
                last > first &&
                last <= end);
        }));
}
export async function historyRequest(slice, path) {
    slice.input.signal?.throwIfAborted();
    if (slice.remaining <= 0) {
        throw new RangeError("History slice budget exhausted.");
    }
    slice.remaining--;
    return await slice.input.read(path);
}
/** Read immutable attempt/jobs before admitting timing; no updated_at duration fallback. */
export async function readHistoryRun(listed, slice) {
    const { repository } = slice.input.board;
    const prefix = `/repos/${repository.owner}/${repository.repo}`;
    const read = (path) => historyRequest(slice, path);
    try {
        const response = await read(`${prefix}/actions/runs/${listed.id}/attempts/1`);
        const run = mapRun(response.body, repository);
        if (run.id !== listed.id ||
            run.workflowId !== listed.workflowId ||
            run.headSha !== listed.headSha ||
            run.event !== listed.event ||
            !eligibleHistoryRun(run, slice)) {
            throw new InvalidResponse();
        }
        const jobs = await readPages({
            section: "jobs",
            path: `${prefix}/actions/runs/${run.id}/attempts/1/jobs`,
            key: "jobs",
            map: mapJob,
        }, { read, maxPages: 2, ...(slice.input.signal ? { signal: slice.input.signal } : {}) });
        slice.issues.push(...jobs.issues);
        const completed = { ...run, jobs: jobs.items, jobsCoverage: jobs.coverage };
        if (!completeTiming(completed, Date.parse(slice.cache.windowEnd))) {
            slice.cache.truncated = true;
            return null;
        }
        try {
            const definition = completed.event === "pull_request"
                ? (await readPullRequestDefinitions({
                    prefix,
                    runs: [completed],
                    read,
                    graphql: slice.input.definitionRead,
                    now: slice.input.now,
                    ...(slice.input.signal ? { signal: slice.input.signal } : {}),
                })).get(workflowRunKey(completed))
                : await readHistoricalDefinition(prefix, completed, read);
            return definition ? { ...completed, definition } : completed;
        }
        catch (error) {
            slice.cache.truncated = true;
            slice.issues.push(issueFor("workflows", error, slice.input.signal));
            return completed;
        }
    }
    catch (error) {
        slice.cache.truncated = true;
        slice.issues.push(issueFor("workflows", error, slice.input.signal));
        return null;
    }
}
//# sourceMappingURL=stage-history-runs.js.map