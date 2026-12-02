import type { Row } from "../lib/derive.js";
import { type Scale } from "../lib/time.js";
import type { Span } from "../model.js";
export declare function trackLayout(row: Row, scale: Scale, now: number): {
    live: Span | undefined;
    first: import("@pr-monitor/core").ForecastSegment | undefined;
    restEnd: number | null;
    liveContinues: boolean;
    waitContinues: boolean;
    stages: Span[];
    wait: {
        start: number;
        labels: string[];
    } | null;
    restWidth: number;
    restLabel: string | null;
    waitDone: number;
    projFrom: number;
    start: number;
    end: number;
    projEnd: number | null;
    shipped: string | null;
    tailEnd: number | null;
};
export interface TrackViewProps {
    row: Row;
    scale: Scale;
    now: number;
    layout: ReturnType<typeof trackLayout>;
}
//# sourceMappingURL=track-layout.d.ts.map