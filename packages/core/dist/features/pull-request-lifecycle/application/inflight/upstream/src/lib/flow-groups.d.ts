import type { Span, WorkflowJob } from "../model.js";
import type { Group } from "./flow-types.js";
export declare function declaredGroups(span: Span, workflow: WorkflowJob[]): {
    groups: Group[];
    alias: Map<string, Group>;
    basesOf: Map<string, string[]>;
} | null;
export declare function visibleGroups(span: Span, groups: Group[], basesOf: Map<string, string[]>, jobDurations: Record<string, number[]>): Group[];
//# sourceMappingURL=flow-groups.d.ts.map