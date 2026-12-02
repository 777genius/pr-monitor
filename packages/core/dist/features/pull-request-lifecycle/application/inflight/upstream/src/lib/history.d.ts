import type { Pr, Span } from "../model.js";
export declare function comparableJobHistory(prs: readonly Pr[], at: number, excludedId?: string): Map<string, Record<string, number[]>>;
export declare function comparableSpanHistory(spans: readonly Span[], at: number, excludedId?: string): Map<string, Record<string, number[]>>;
export declare function historyForSpan(span: Span, cohorts: ReadonlyMap<string, Record<string, number[]>>): Record<string, number[]>;
//# sourceMappingURL=history.d.ts.map