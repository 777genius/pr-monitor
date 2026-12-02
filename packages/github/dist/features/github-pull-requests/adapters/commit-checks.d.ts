import type { Check, Coverage } from "@pr-monitor/core";
import type { Sources } from "./reader-context.js";
import { type ReadContext } from "./pagination.js";
export declare function latestChecks(checks: readonly Check[]): readonly Check[];
export declare function collectChecks(prefix: string, head: string, context: ReadContext): Promise<Pick<Sources, "checks" | "statuses">>;
export declare function checksCoverage(sources: Pick<Sources, "checks" | "statuses">): Coverage;
//# sourceMappingURL=commit-checks.d.ts.map