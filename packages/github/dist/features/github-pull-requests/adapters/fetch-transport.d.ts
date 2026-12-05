import type { GitHubGraphQLTransport, GitHubTransport } from "./transport.js";
export interface FetchTransportOptions {
    /** Called inside the trusted host. Credentials are never stored by PR Monitor. */
    readonly getToken?: (signal?: AbortSignal) => Promise<string>;
    readonly fetch?: typeof globalThis.fetch;
}
/** Fixed-operation GraphQL reads use the same ephemeral host credential as REST. */
export declare function createFetchGraphQLTransport(options?: FetchTransportOptions): GitHubGraphQLTransport;
/** Official api.github.com only; redirect and response-size limits keep this out of generic proxy territory. */
export declare function createFetchTransport(options?: FetchTransportOptions): GitHubTransport;
//# sourceMappingURL=fetch-transport.d.ts.map