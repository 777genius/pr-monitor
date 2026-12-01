import type { GitHubGraphQLTransport, GitHubReaderOptions } from "./transport.js";
/** Final queue proofs share the inventory's source owner and total request budget. */
export declare function createBoardGraphQLSlice(sources: GitHubReaderOptions): {
    inventory: import("@pr-monitor/core").RepositoryBoardReader;
    queueRead: GitHubGraphQLTransport | undefined;
};
//# sourceMappingURL=board-graphql-slice.d.ts.map