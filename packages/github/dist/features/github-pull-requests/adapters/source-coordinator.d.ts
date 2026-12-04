import type { GitHubReaderOptions } from "./transport.js";
/** A single source throttle for REST and GraphQL inside one host grant.
 * It does not retry, reuse credentials, or treat a permission denial as a rate limit.
 */
export declare function coordinateSources(options: GitHubReaderOptions): GitHubReaderOptions;
//# sourceMappingURL=source-coordinator.d.ts.map