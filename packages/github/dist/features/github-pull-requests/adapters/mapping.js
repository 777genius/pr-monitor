import { hasNonzeroNumber, hasText, array, boolean, integer, InvalidResponse, optionalTimestamp, record, safeUrl, sha, string, timestamp, } from "./validation.js";
import { assertRepositoryIdentity } from "./repository-binding.js";
function executionStatus(value) {
    switch (value) {
        case "queued":
        case "in_progress":
        case "completed":
        case "waiting":
        case "pending":
        case "requested":
            return value;
        default:
            return "unknown";
    }
}
function conclusion(value) {
    switch (value) {
        case null:
        case undefined:
            return null;
        case "success":
        case "failure":
        case "cancelled":
        case "timed_out":
        case "neutral":
        case "skipped":
        case "action_required":
        case "stale":
        case "startup_failure":
            return value;
        default:
            return "unknown";
    }
}
export function mapPullRequest(value, repository, expectedRepositoryId) {
    const row = record(value);
    const head = record(row.head);
    const base = record(row.base);
    const baseRepo = record(base.repo);
    assertRepositoryIdentity(baseRepo.node_id, expectedRepositoryId);
    const repositoryId = repositoryIdentity(baseRepo).nodeId;
    const baseOwner = record(baseRepo.owner);
    if (string(baseOwner.login).toLowerCase() !== repository.owner.toLowerCase() ||
        string(baseRepo.name).toLowerCase() !== repository.repo.toLowerCase()) {
        throw new InvalidResponse();
    }
    const state = row.state;
    if (state !== "open" && state !== "closed") {
        throw new InvalidResponse();
    }
    const number = integer(row.number);
    return {
        repository,
        ...(hasText(repositoryId) ? { repositoryId } : {}),
        number,
        title: string(row.title),
        url: `https://github.com/${repository.owner}/${repository.repo}/pull/${number}`,
        author: row.user === null ? "deleted-user" : string(record(row.user).login, 100),
        headSha: sha(head.sha),
        headBranch: string(head.ref, 512),
        baseBranch: string(base.ref, 512),
        state: (row.merged_at !== null && row.merged_at !== undefined) || row.merged === true
            ? "merged"
            : state,
        draft: boolean(row.draft),
        createdAt: timestamp(row.created_at),
        updatedAt: timestamp(row.updated_at),
    };
}
export function mapCheck(value) {
    const row = record(value);
    const name = string(row.name, 512);
    const appId = row.app === null || row.app === undefined ? "unknown" : String(integer(record(row.app).id));
    return {
        id: `check-${integer(row.id)}`,
        context: `check:${appId}:${name}`,
        name,
        headSha: sha(row.head_sha),
        status: executionStatus(row.status),
        conclusion: conclusion(row.conclusion),
        startedAt: optionalTimestamp(row.started_at),
        completedAt: optionalTimestamp(row.completed_at),
        url: safeUrl(row.html_url),
        source: "check",
    };
}
export function mapStatus(value, headSha) {
    const row = record(value);
    const name = string(row.context, 512);
    const state = row.state;
    return {
        id: `status-${integer(row.id)}`,
        context: `status:${name}`,
        name,
        headSha,
        status: state === "pending"
            ? "pending"
            : state === "success" || state === "failure" || state === "error"
                ? "completed"
                : "unknown",
        conclusion: state === "success" ? "success" : state === "failure" || state === "error" ? "failure" : null,
        // Status posting timestamps are not job start/completion timestamps.
        startedAt: null,
        completedAt: null,
        url: safeUrl(row.target_url),
        source: "status",
    };
}
export function mapJob(value) {
    const row = record(value);
    return {
        id: integer(row.id),
        name: string(row.name, 512),
        status: executionStatus(row.status),
        conclusion: conclusion(row.conclusion),
        createdAt: optionalTimestamp(row.created_at),
        startedAt: optionalTimestamp(row.started_at),
        completedAt: optionalTimestamp(row.completed_at),
        url: safeUrl(row.html_url),
    };
}
function repositoryIdentity(value) {
    if (!(value !== null) || typeof value !== "object" || Array.isArray(value)) {
        return {};
    }
    const row = value;
    return {
        ...(typeof row.node_id === "string" && row.node_id.length > 0 && row.node_id.length <= 512
            ? { nodeId: row.node_id }
            : {}),
        ...(typeof row.id === "number" && Number.isSafeInteger(row.id) && row.id > 0
            ? { databaseId: row.id }
            : {}),
    };
}
function pullRequestRefs(value) {
    if (!Array.isArray(value)) {
        return [];
    }
    return array(value).flatMap((item) => {
        try {
            const row = record(item);
            const head = record(row.head);
            const base = record(row.base);
            const headRepo = repositoryIdentity(head.repo);
            const baseRepo = repositoryIdentity(base.repo);
            if (!hasNonzeroNumber(headRepo.databaseId) || !hasNonzeroNumber(baseRepo.databaseId)) {
                return [];
            }
            return [
                {
                    number: integer(row.number),
                    headSha: sha(head.sha),
                    headRepositoryDatabaseId: headRepo.databaseId,
                    baseRepositoryDatabaseId: baseRepo.databaseId,
                },
            ];
        }
        catch {
            return [];
        }
    });
}
export function mapRun(value, repository, jobs = []) {
    const row = record(value);
    const id = integer(row.id);
    const runRepo = repositoryIdentity(row.repository);
    const headRepo = repositoryIdentity(row.head_repository);
    return {
        id,
        ...(typeof row.node_id === "string" ? { nodeId: string(row.node_id, 512) } : {}),
        workflowId: integer(row.workflow_id),
        ...(hasText(runRepo.nodeId) ? { repositoryId: runRepo.nodeId } : {}),
        ...(hasNonzeroNumber(runRepo.databaseId) ? { repositoryDatabaseId: runRepo.databaseId } : {}),
        ...(hasText(headRepo.nodeId) ? { headRepositoryId: headRepo.nodeId } : {}),
        ...(hasNonzeroNumber(headRepo.databaseId)
            ? { headRepositoryDatabaseId: headRepo.databaseId }
            : {}),
        ...(typeof row.event === "string" ? { event: string(row.event, 128) } : {}),
        ...(typeof row.head_branch === "string" ? { headBranch: string(row.head_branch, 512) } : {}),
        ...(typeof row.path === "string" ? { definitionPath: string(row.path, 2048) } : {}),
        ...(Array.isArray(row.pull_requests)
            ? {
                pullRequestNumbers: array(row.pull_requests).map((item) => integer(record(item).number)),
                pullRequestRefs: pullRequestRefs(row.pull_requests),
            }
            : {}),
        name: row.name === null || row.name === undefined ? "Workflow" : string(row.name, 512),
        headSha: sha(row.head_sha),
        attempt: integer(row.run_attempt),
        status: executionStatus(row.status),
        conclusion: conclusion(row.conclusion),
        createdAt: timestamp(row.created_at),
        startedAt: optionalTimestamp(row.run_started_at),
        updatedAt: timestamp(row.updated_at),
        url: `https://github.com/${repository.owner}/${repository.repo}/actions/runs/${id}/attempts/${integer(row.run_attempt)}`,
        jobs,
    };
}
export function mapReview(value) {
    const row = record(value);
    const id = integer(row.id);
    let state;
    switch (row.state) {
        case "APPROVED":
            state = "approved";
            break;
        case "CHANGES_REQUESTED":
            state = "changes_requested";
            break;
        case "COMMENTED":
            state = "commented";
            break;
        case "DISMISSED":
            state = "dismissed";
            break;
        case "PENDING":
            state = "pending";
            break;
        default:
            state = "unknown";
    }
    return {
        id,
        state,
        author: row.user === null || row.user === undefined
            ? `deleted-user-${id}`
            : string(record(row.user).login, 100),
        commitSha: row.commit_id === null || row.commit_id === undefined ? null : sha(row.commit_id),
        submittedAt: optionalTimestamp(row.submitted_at),
        url: safeUrl(row.html_url),
    };
}
export function responseItems(body, key) {
    return array(key !== undefined ? record(body)[key] : body);
}
export function mapMerge(body) {
    const row = record(body);
    return {
        mergeable: row.mergeable === null || row.mergeable === undefined ? null : boolean(row.mergeable),
        state: row.mergeable_state === null || row.mergeable_state === undefined
            ? "unknown"
            : string(row.mergeable_state, 64),
    };
}
//# sourceMappingURL=mapping.js.map