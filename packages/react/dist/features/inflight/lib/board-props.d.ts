import type { RefreshState, Snapshot } from "../model.js";
import type { InflightSessionActions } from "./context.js";
import type { InflightAccuracyGeneration, InflightDisplayedProjection } from "@pr-monitor/core";
export interface InflightBoardProps {
    snapshot: Snapshot;
    refresh: RefreshState | null;
    loadError?: string | null;
    onRefresh: () => Promise<void>;
    projectKey: string;
    isActive?: boolean;
    onOpenUrl: (url: string) => void;
    sessionActions?: InflightSessionActions;
    projectionGeneration?: InflightAccuracyGeneration;
    onProjectionDisplayed?: (observation: InflightDisplayedProjection) => void;
    /** Optional host clock for deterministic replay; live boards use wall time. */
    clock?: number;
}
//# sourceMappingURL=board-props.d.ts.map