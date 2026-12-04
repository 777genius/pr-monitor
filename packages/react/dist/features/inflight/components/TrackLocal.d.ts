import type { Row } from "../lib/derive.js";
import { type Scale } from "../lib/time.js";
import type { TrackViewProps } from "./track-layout.js";
export declare function AgentMark({ row, scale }: {
    row: Row;
    scale: Scale;
}): import("react").JSX.Element | null;
export declare function TrackActivity({ row, scale }: {
    row: Row;
    scale: Scale;
}): import("react").JSX.Element[];
export declare function TrackLocalRuns({ row, scale, now }: TrackViewProps): import("react").JSX.Element[];
export declare function TrackLocalMarks({ row, scale }: {
    row: Row;
    scale: Scale;
}): import("react").JSX.Element[];
//# sourceMappingURL=TrackLocal.d.ts.map