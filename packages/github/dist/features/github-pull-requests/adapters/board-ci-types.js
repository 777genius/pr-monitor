export const boardCiKey = (pr) => JSON.stringify([
    pr.nodeId,
    pr.number,
    pr.state,
    pr.headRepositoryId,
    pr.headSha,
    pr.baseBranch,
    pr.mergeCommitSha,
]);
//# sourceMappingURL=board-ci-types.js.map