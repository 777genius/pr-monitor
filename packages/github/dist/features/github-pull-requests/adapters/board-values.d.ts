import type { RepositoryBoardPullRequest, SnapshotIssue } from "@pr-monitor/core";
export declare function boundedLimit(value: number | undefined, fallback: number, maximum: number): number;
export declare function nullableString(value: unknown, maximum?: number): string | null;
export declare function nullableNumber(value: unknown): number | null;
export declare function issue(section: SnapshotIssue["section"], code: SnapshotIssue["code"], message: string): SnapshotIssue;
export declare function graphqlRoot(body: unknown): {
    readonly data: Record<string, unknown>;
    readonly hasErrors: boolean;
};
export declare function chunks<T>(items: readonly T[], size: number): T[][];
export declare function compareUpdated(a: RepositoryBoardPullRequest, b: RepositoryBoardPullRequest): number;
//# sourceMappingURL=board-values.d.ts.map