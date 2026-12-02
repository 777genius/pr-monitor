import type { GitHubReaderOptions, GitHubResponse } from "./transport.js";
export type Read = (path: string) => Promise<GitHubResponse>;
/** Cache lifetime is exactly one host authorization scope. Every hit is revalidated with GitHub. */
export declare function createRequestClient(options: GitHubReaderOptions, now: () => string): (budget: number, signal?: AbortSignal) => Read;
//# sourceMappingURL=request-client.d.ts.map