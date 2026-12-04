import { autoUpdate, computePosition, flip, getOverflowAncestors, offset, shift, size, } from "@floating-ui/dom";
import { useLayoutEffect, useState } from "react";
import { useBoardOverlayBoundary } from "./context.js";
async function computeBoardTooltipPosition(target, overlay, constraints, isCurrent) {
    const collision = { boundary: constraints.boundary, padding: 12 };
    let anchor = "";
    overlay.style.removeProperty("max-width");
    overlay.style.removeProperty("max-height");
    const position = await computePosition(target, overlay, {
        placement: "top",
        strategy: "absolute",
        middleware: [
            offset(3),
            flip({ ...collision, crossAxis: false }),
            shift(collision),
            size({
                ...collision,
                apply({ availableWidth, availableHeight }) {
                    if (isCurrent()) {
                        overlay.style.maxWidth = `${Math.max(0, Math.min(constraints.widthCap, availableWidth))}px`;
                        overlay.style.maxHeight = `${Math.max(0, availableHeight)}px`;
                    }
                },
            }),
            {
                name: "triggerAnchor",
                fn({ x, rects, placement }) {
                    const center = rects.reference.x + rects.reference.width / 2 - x;
                    anchor = `${center}px ${placement === "top" ? rects.floating.height : 0}px`;
                    return {};
                },
            },
        ],
    });
    return { x: position.x, y: position.y, placement: position.placement, anchor };
}
/** Use a single DOM positioner that converts the host offset-parent coordinates correctly. */
export function useBoardTooltipPosition(open, targetRef, overlayRef) {
    const { boundaryElement } = useBoardOverlayBoundary();
    const [position, setPosition] = useState(null);
    useLayoutEffect(() => {
        const target = targetRef.current;
        const overlay = overlayRef.current;
        if (!open || target === null || overlay === null || boundaryElement === undefined) {
            return;
        }
        overlay.style.removeProperty("max-width");
        overlay.style.removeProperty("max-height");
        const cssMaxWidth = Number.parseFloat(getComputedStyle(overlay).maxWidth);
        const widthCap = Number.isFinite(cssMaxWidth) ? cssMaxWidth : Infinity;
        const boundary = [
            boundaryElement,
            ...getOverflowAncestors(boundaryElement).filter((ancestor) => ancestor instanceof Element),
        ];
        let active = true;
        let sequence = 0;
        const updatePosition = async () => {
            const generation = ++sequence;
            const isCurrent = () => active && generation === sequence;
            try {
                const next = await computeBoardTooltipPosition(target, overlay, { boundary, widthCap }, isCurrent);
                if (isCurrent()) {
                    setPosition(next);
                }
            }
            catch {
                if (isCurrent()) {
                    setPosition(null);
                }
            }
        };
        const update = () => {
            void updatePosition();
        };
        const stop = autoUpdate(target, overlay, update);
        const observer = new ResizeObserver(update);
        observer.observe(boundaryElement);
        return () => {
            active = false;
            observer.disconnect();
            stop();
        };
    }, [open, targetRef, overlayRef, boundaryElement]);
    return position;
}
//# sourceMappingURL=board-tooltip-position.js.map