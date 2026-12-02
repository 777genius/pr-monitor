import type { ReactNode } from "react";
import type { Snapshot, Span } from "../model.js";
/**
 * Where a run stands, group by group, the same in every tooltip that shows progress: what is running against its
 * usual time, what comes next, what failed, and the slowest of what is done.
 */
export declare function runProgressSections(span: Span, snap: Snapshot, now: number): Array<{
    title: string;
    body: ReactNode;
}>;
//# sourceMappingURL=run-progress.d.ts.map