import { type RefObject } from "react";
import { type BoardTooltipPosition } from "./board-tooltip-layout.js";
/** Use a single DOM positioner that converts the host offset-parent coordinates correctly. */
export declare function useBoardTooltipPosition(open: boolean, targetRef: RefObject<Element | null>, overlayRef: RefObject<HTMLDivElement | null>): BoardTooltipPosition | null;
//# sourceMappingURL=board-tooltip-position.d.ts.map