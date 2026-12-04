import type { GitHubGraphQLTransport, GitHubReaderOptions } from "./transport.js";
/** Inventory, optional proofs and final queue fences share one bounded source owner. */
export declare function createBoardGraphQLSlice(sources: GitHubReaderOptions, includeHistory?: boolean): {
    inventory: import("@pr-monitor/core").RepositoryBoardReader;
    queueRead: GitHubGraphQLTransport | undefined;
    definitionRead: GitHubGraphQLTransport | undefined;
    shippingRead: GitHubGraphQLTransport | undefined;
};
//# sourceMappingURL=board-graphql-slice.d.ts.map