import { InvalidResponse, record } from "./validation.js";
import { mapRun, responseItems } from "./mapping.js";
import { header } from "./errors.js";
import { issueFor, truncated } from "./pagination.js";
import { eligibleHistoryRun, historyRequest } from "./stage-history-runs.js";
import { HISTORY_MAX_PAGES, HISTORY_MAX_PUSHES, HISTORY_MAX_RUNS, } from "./stage-history-types.js";
export async function readHistoryPage(slice) {
    const { cache, input } = slice;
    const page = cache.nextPage;
    if (page === null) {
        return;
    }
    const { repository } = input.board;
    const path = `/repos/${repository.owner}/${repository.repo}/actions/runs?status=success&created=${cache.windowStart.slice(0, 10)}..${cache.windowEnd.slice(0, 10)}&per_page=100&page=${page}`;
    try {
        const response = await historyRequest(slice, path);
        const raw = responseItems(response.body, "workflow_runs");
        if (raw.length > 100) {
            throw new InvalidResponse();
        }
        const count = record(response.body).total_count;
        if (typeof count === "number" && Number.isSafeInteger(count) && count >= 0) {
            cache.expectedTotal = Math.max(cache.expectedTotal ?? 0, count);
        }
        const runs = raw.map((value) => mapRun(value, repository));
        const countAdded = appendCandidates(runs, slice);
        const more = /;\s*rel="?next"?/.test(header(response, "link") ?? "") || raw.length === 100;
        cache.nextPage =
            more &&
                page < HISTORY_MAX_PAGES &&
                countAdded > 0 &&
                cache.runs.length + cache.pending.length < HISTORY_MAX_RUNS
                ? page + 1
                : null;
        if (!more && cache.expectedTotal !== null && cache.seen.size < cache.expectedTotal) {
            cache.truncated = true;
        }
        if (more && cache.nextPage === null) {
            cache.truncated = true;
            slice.issues.push(truncated("workflows"));
        }
    }
    catch (error) {
        slice.issues.push(issueFor("workflows", error, input.signal));
        cache.truncated = true;
        cache.nextPage = null;
    }
}
function appendCandidates(runs, slice) {
    const { cache } = slice;
    let count = 0;
    for (const run of runs.toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))) {
        const key = JSON.stringify([run.id, run.attempt]);
        if (cache.seen.has(key)) {
            continue;
        }
        cache.seen.add(key);
        count++;
        if (!eligibleHistoryRun(run, slice)) {
            continue;
        }
        if (run.event === "push") {
            if (cache.pushes >= HISTORY_MAX_PUSHES) {
                continue;
            }
            cache.pushes++;
        }
        if (cache.runs.length + cache.pending.length >= HISTORY_MAX_RUNS) {
            cache.truncated = true;
            break;
        }
        cache.pending.push(run);
    }
    return count;
}
//# sourceMappingURL=stage-history-inventory.js.map