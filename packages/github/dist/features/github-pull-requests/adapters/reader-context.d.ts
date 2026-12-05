import type { Check, WorkflowRun, Review, ReaderResult } from "@pr-monitor/core";
import type { ReadContext, SourceItems } from "./pagination.js";
export interface ReaderContext extends ReadContext {
    readonly now: () => string;
    readonly maxRuns: number;
    readonly maxAttempts: number;
    readonly observeDeployments: boolean;
    readonly expectedRepositoryId?: string;
}
export interface Sources {
    readonly checks: SourceItems<Check>;
    readonly statuses: SourceItems<Check>;
    readonly workflows: SourceItems<WorkflowRun>;
    readonly reviews: SourceItems<Review>;
}
export declare function limit(value: number | undefined, fallback: number, maximum: number): number;
export declare function invalidRequest(): ReaderResult<never>;
//# sourceMappingURL=reader-context.d.ts.map