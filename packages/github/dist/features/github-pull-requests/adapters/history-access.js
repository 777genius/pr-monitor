import { historyPolicy } from "./stage-history-policy.js";
import { parseGitHubHistoryCheckpoint } from "./history-checkpoint.js";
import { restoreHistory } from "./history-restoration.js";
import { serializeHistory } from "./history-serialization.js";
import { issue } from "./board-values.js";
const unavailable = () => issue("workflows", "unknown", "Historical CI persistence is unavailable; continuity is partial.");
export function createHistoryAccess(options, request, current) {
    const store = options.history;
    if (!store) {
        return undefined;
    }
    const scope = (board) => ({
        repositoryId: board.repositoryId,
        policyKey: JSON.stringify([
            1,
            board.defaultBranch,
            request.includeDeployments === true,
            options.observeDeployments === true,
            request.stageHistory === undefined ? null : historyPolicy(request.stageHistory),
            options.maxPages ?? 3,
            options.maxRuns ?? 4,
            options.maxAttempts ?? 2,
        ]),
    });
    return {
        async restore(board) {
            try {
                request.signal?.throwIfAborted();
                const identity = scope(board);
                const value = await store.load(identity, request.signal);
                request.signal?.throwIfAborted();
                if (!current() || value === null) {
                    return { state: undefined, issues: [] };
                }
                const checkpoint = parseGitHubHistoryCheckpoint(value, identity, board.generatedAt);
                return checkpoint
                    ? { state: restoreHistory(checkpoint, board, request), issues: [] }
                    : { state: undefined, issues: [unavailable()] };
            }
            catch {
                request.signal?.throwIfAborted();
                return { state: undefined, issues: [unavailable()] };
            }
        },
        async stage(board, state) {
            try {
                request.signal?.throwIfAborted();
                if (current()) {
                    const identity = scope(board);
                    await store.stage(identity, serializeHistory(state, board, identity), request.signal);
                }
                request.signal?.throwIfAborted();
                return [];
            }
            catch {
                request.signal?.throwIfAborted();
                return [unavailable()];
            }
        },
    };
}
//# sourceMappingURL=history-access.js.map