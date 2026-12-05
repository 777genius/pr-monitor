import { type Placement } from "@floating-ui/dom";
export interface BoardTooltipPosition {
    x: number;
    top: number | undefined;
    bottom: number | undefined;
    placement: Placement;
    anchor: string;
    overflow: "auto" | "visible";
}
/** Retain source layout metrics while keeping the board's collision constraints. */
export declare function computeBoardTooltipLayout(target: Element, overlay: HTMLDivElement, constraints: {
    boundary: Element[];
    widthCap: number;
}, isCurrent: () => boolean): Promise<BoardTooltipPosition>;
//# sourceMappingURL=board-tooltip-layout.d.ts.map