import type { RefreshState } from "../model.js";
/** Refresh, with the server's refresh shown step by step: open while it runs, and on hover afterwards. */
export declare function RefreshButton({ refresh, wall, onRefresh, }: {
    refresh: RefreshState | null;
    wall: number;
    onRefresh: () => Promise<void>;
}): import("react").JSX.Element;
//# sourceMappingURL=RefreshButton.d.ts.map