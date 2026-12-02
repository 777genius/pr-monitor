import type { ReaderError } from "@pr-monitor/core";
import type { GitHubResponse } from "./transport.js";
export declare class SourceFailure extends Error {
    readonly safe: ReaderError;
    readonly truncated: boolean;
    constructor(safe: ReaderError, truncated?: boolean);
}
export declare function safeError(error: unknown, signal?: AbortSignal): ReaderError;
export declare function header(response: GitHubResponse, name: string): string | undefined;
export declare function rejectHttp(response: GitHubResponse, now: string): never;
//# sourceMappingURL=errors.d.ts.map