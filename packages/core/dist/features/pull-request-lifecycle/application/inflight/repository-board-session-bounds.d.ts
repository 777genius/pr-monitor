import type { RepositoryBoardSessionActivity, RepositoryBoardSessionMessage } from "../models/repository-board.js";
export declare function clampIntervals(intervals: readonly (readonly [string, string])[], start: number, now: number): Array<[string, string]>;
export declare function clampMessage(message: RepositoryBoardSessionMessage | null, start: number, now: number): {
    role: "agent" | "user";
    text: string;
    at: string;
} | null;
export declare function sessionFolder(folder: string, fallback: string): string;
export declare function branchActivity(source: RepositoryBoardSessionActivity, start: number, now: number): Record<string, Array<[string, string]>>;
export declare function sessionBounds(source: RepositoryBoardSessionActivity, activity: Array<[string, string]>, windowStart: number, now: number): {
    start: string;
    end: string;
} | null;
//# sourceMappingURL=repository-board-session-bounds.d.ts.map