import type { Span } from "../model.js";
import type { TrackViewProps } from "./track-layout.js";
export declare function TrackStage({ span: s, row, scale, now, layout, onOpenRun, }: TrackViewProps & {
    span: Span;
    onOpenRun: (pr: number, spanKey: string) => void;
}): import("react").JSX.Element;
export declare function TrackWait({ row, scale, layout }: TrackViewProps): import("react").JSX.Element | null;
//# sourceMappingURL=TrackStages.d.ts.map