import { InvalidResponse, record, string, integer, safeUrl, boolean, timestamp, optionalTimestamp, } from "./validation.js";
import { nullableString, nullableNumber } from "./board-values.js";
export function mapInventoryPullRequest(value, repository) {
    const row = record(value);
    const state = row.state;
    if (state !== "OPEN" && state !== "CLOSED" && state !== "MERGED") {
        throw new InvalidResponse();
    }
    const headRepository = row.headRepository === null || row.headRepository === undefined
        ? null
        : record(row.headRepository);
    const author = row.author === null || row.author === undefined ? null : record(row.author);
    const mergeable = row.mergeable === "MERGEABLE" ? true : row.mergeable === "CONFLICTING" ? false : null;
    return {
        repository,
        number: integer(row.number),
        title: string(row.title, 1024),
        url: safeUrl(row.url) ?? "",
        author: author ? string(author.login, 100) : "deleted-user",
        headSha: string(row.headRefOid, 64),
        headBranch: string(row.headRefName, 512),
        baseBranch: string(row.baseRefName, 512),
        state: state === "OPEN" ? "open" : state === "MERGED" ? "merged" : "closed",
        draft: boolean(row.isDraft),
        createdAt: timestamp(row.createdAt),
        updatedAt: timestamp(row.updatedAt),
        nodeId: string(row.id, 256),
        headRepositoryId: headRepository ? nullableString(headRepository.id, 256) : null,
        headRepositoryFullName: headRepository
            ? nullableString(headRepository.nameWithOwner, 512)
            : null,
        baseSha: nullableString(row.baseRefOid, 64),
        closedAt: optionalTimestamp(row.closedAt),
        mergedAt: optionalTimestamp(row.mergedAt),
        mergeCommitSha: row.mergeCommit === null || row.mergeCommit === undefined
            ? null
            : nullableString(record(row.mergeCommit).oid, 64),
        additions: nullableNumber(row.additions),
        deletions: nullableNumber(row.deletions),
        changedFiles: nullableNumber(row.changedFiles),
        mergeable,
        mergeState: nullableString(row.mergeStateStatus, 64),
        queue: null,
        reviewThreads: [],
        reviewThreadCount: null,
        reviewThreadsComplete: false,
        timeline: [],
        timelineComplete: false,
    };
}
//# sourceMappingURL=board-inventory-mapping.js.map