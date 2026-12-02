import type { Coverage, SnapshotIssue } from "@pr-monitor/core";
import type { Read } from "./request-client.js";
export interface SourceItems<T> {
    readonly items: readonly T[];
    readonly coverage: Coverage;
    readonly issues: readonly SnapshotIssue[];
}
export interface ReadContext {
    readonly read: Read;
    readonly maxPages: number;
    readonly signal?: AbortSignal;
}
interface Query<T> {
    readonly section: SnapshotIssue["section"];
    readonly path: string;
    readonly map: (value: unknown) => T;
    readonly key?: string;
}
export declare function truncated(section: SnapshotIssue["section"]): SnapshotIssue;
export declare function issueFor(section: SnapshotIssue["section"], error: unknown, signal?: AbortSignal): SnapshotIssue;
export declare function readPages<T>(query: Query<T>, context: ReadContext): Promise<SourceItems<T>>;
export {};
//# sourceMappingURL=pagination.d.ts.map