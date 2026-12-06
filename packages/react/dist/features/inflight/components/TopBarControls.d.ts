import { type GroupBy, type OrderBy } from "../lib/derive.js";
import type { Freshness } from "../lib/freshness.js";
import type { RefreshState } from "../model.js";
export interface ControlsProps {
    now: number;
    /** This browser's clock, for timing a refresh that is still running. */
    wall: number;
    refresh: RefreshState | null;
    fresh: Freshness;
    group: GroupBy;
    order: OrderBy;
    onGroup: (g: GroupBy) => void;
    onOrder: (o: OrderBy) => void;
    onZoom: (factor: number) => void;
    onNow: () => void;
    onRefresh: () => Promise<void>;
}
export declare function TopBarControls({ now, wall, refresh, fresh, group, order, onGroup, onOrder, onZoom, onNow, onRefresh, }: ControlsProps): import("react").JSX.Element;
//# sourceMappingURL=TopBarControls.d.ts.map