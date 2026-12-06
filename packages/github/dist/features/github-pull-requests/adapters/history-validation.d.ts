import type { GitHubHistoryRun, GitHubHistoryRunIdentity } from "./history-port.js";
export declare function historyObject(value: unknown, keys: readonly string[]): Record<string, unknown>;
export declare function historyArray(value: unknown, maximum: number): readonly unknown[];
export declare function historyText(value: unknown, maximum?: number): string;
export declare function historySha(value: unknown): string;
export declare function historyTime(value: unknown, end: number, start?: number): string;
export declare function historyIdentity(value: unknown, repositoryId: string, end: number): GitHubHistoryRunIdentity;
export declare function pendingIdentity(value: unknown, repositoryId: string, end: number): GitHubHistoryRunIdentity;
export declare function terminalRun(value: unknown, repositoryId: string, end: number): GitHubHistoryRun;
export declare function terminalEnd(run: GitHubHistoryRun): number;
//# sourceMappingURL=history-validation.d.ts.map