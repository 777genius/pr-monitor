import type { InflightBoardProps } from "./board-props.js";
import { type Row } from "./derive.js";
interface OpenRun {
    pr: number;
    spanKey: string;
}
export declare function useBoardState(props: Readonly<InflightBoardProps>): {
    rootRef: import("react").RefObject<HTMLDivElement | null>;
    snap: import("@pr-monitor/core").InflightSnapshot;
    now: number;
    selectedRow: Row | undefined;
    runPr: import("@pr-monitor/core").InflightPullRequest | undefined;
    runSpan: import("@pr-monitor/core").InflightSpan | undefined;
    selection: {
        selected: number | null;
        run: OpenRun | null;
        jump: (pr: number | null) => void;
        toggle: (pr: number) => void;
        openRun: (pr: number, spanKey: string) => void;
        closeRun: () => void;
        closePanel: () => void;
    };
    topBar: {
        summary: import("@pr-monitor/core").Summary;
        now: number;
        wall: number;
        refresh: import("@pr-monitor/core").InflightRefreshState | null;
        registry: import("@pr-monitor/core").InflightRegistry;
        split: import("@pr-monitor/core").TimeSplit;
        accuracy: import("@pr-monitor/core").InflightAccuracy;
        fresh: import("./freshness.js").Freshness;
        group: import("@pr-monitor/core").GroupBy;
        order: import("@pr-monitor/core").OrderBy;
        onGroup: import("react").Dispatch<import("react").SetStateAction<import("@pr-monitor/core").GroupBy>>;
        onOrder: import("react").Dispatch<import("react").SetStateAction<import("@pr-monitor/core").OrderBy>>;
        onZoom: (factor: number, clientX?: number) => void;
        onNow: () => void;
        onJump: (pr: number | null) => void;
        onRefresh: () => Promise<void>;
    };
    timeline: {
        groups: import("@pr-monitor/core").Group[];
        deploys: import("@pr-monitor/core").Deploy[];
        scale: import("./time.js").Scale;
        now: number;
        selected: number | null;
        showState: boolean;
        onSelect: (pr: number) => void;
        onOpenRun: (pr: number, spanKey: string) => void;
        scrollRef: import("react").RefObject<HTMLDivElement | null>;
        stale: boolean;
    };
};
export {};
//# sourceMappingURL=board-state.d.ts.map