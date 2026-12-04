import { type Placement } from "@floating-ui/dom";
import { type RefObject } from "react";
interface TooltipPosition {
    x: number;
    y: number;
    placement: Placement;
    anchor: string;
}
/** Use a single DOM positioner that converts the host offset-parent coordinates correctly. */
export declare function useBoardTooltipPosition(open: boolean, targetRef: RefObject<Element | null>, overlayRef: RefObject<HTMLDivElement | null>): TooltipPosition | null;
export {};
//# sourceMappingURL=board-tooltip-position.d.ts.map