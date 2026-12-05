import { type GroupBy, type OrderBy, type Row } from "./derive.js";
import { type Scale } from "./time.js";
interface ViewportInput {
    projectKey: string;
    now: number;
    windowStart: string;
    rows: Row[];
}
export declare function useBoardViewport(input: ViewportInput): {
    saved: import("./view-prefs.js").ViewPrefs | null;
    pxPerMin: number | null;
    setPxPerMin: import("react").Dispatch<import("react").SetStateAction<number | null>>;
    group: GroupBy;
    setGroup: import("react").Dispatch<import("react").SetStateAction<GroupBy>>;
    order: OrderBy;
    setOrder: import("react").Dispatch<import("react").SetStateAction<OrderBy>>;
    scrollRef: import("react").RefObject<HTMLDivElement | null>;
    rootRef: import("react").RefObject<HTMLDivElement | null>;
    anchor: import("react").RefObject<{
        t: number;
        offset: number;
    } | null>;
    scale: Scale;
    nowAt: number;
    zoomAt: (factor: number, clientX?: number) => void;
    toNow: () => void;
};
export {};
//# sourceMappingURL=board-viewport.d.ts.map