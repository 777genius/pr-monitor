import type { GitHubHistoryCheckpoint, GitHubHistoryScope } from "./history-port.js";
export declare const BOARD_HISTORY_WINDOW_MS: number;
/** Canonical whitelist admission shared with host storage. Unknown versions/fields fail closed. */
export declare function parseGitHubHistoryCheckpoint(value: unknown, scope: GitHubHistoryScope, now: string): GitHubHistoryCheckpoint | null;
//# sourceMappingURL=history-checkpoint.d.ts.map