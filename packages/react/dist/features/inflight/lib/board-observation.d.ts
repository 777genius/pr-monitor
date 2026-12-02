import { type RefObject } from "react";
import type { InflightBoardProps } from "./board-props.js";
import type { Row } from "./derive.js";
/** A row must intersect the window and every ancestor that actually clips that axis. */
export declare function isForecastVisible(element: HTMLElement): boolean;
/** An acknowledgement carries identities/clocks only; the host independently reproduces the forecast. */
export declare function useBoardObservation(input: {
    props: Readonly<InflightBoardProps>;
    root: RefObject<HTMLDivElement | null>;
    rows: Row[];
    clock: number;
    stale: boolean;
}): void;
//# sourceMappingURL=board-observation.d.ts.map