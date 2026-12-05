import { autoUpdate, getOverflowAncestors } from "@floating-ui/dom";
import { type RefObject, useLayoutEffect, useState } from "react";
import { type BoardTooltipPosition, computeBoardTooltipLayout } from "./board-tooltip-layout.js";
import { useBoardOverlayBoundary } from "./context.js";

/** Use a single DOM positioner that converts the host offset-parent coordinates correctly. */
export function useBoardTooltipPosition(
  open: boolean,
  targetRef: RefObject<Element | null>,
  overlayRef: RefObject<HTMLDivElement | null>,
) {
  const { boundaryElement } = useBoardOverlayBoundary();
  const [position, setPosition] = useState<BoardTooltipPosition | null>(null);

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
      ...getOverflowAncestors(boundaryElement).filter(
        (ancestor): ancestor is Element => ancestor instanceof Element,
      ),
    ];
    let active = true;
    let sequence = 0;

    const updatePosition = async () => {
      const generation = ++sequence;
      const isCurrent = () => active && generation === sequence;
      try {
        const next = await computeBoardTooltipLayout(
          target,
          overlay,
          { boundary, widthCap },
          isCurrent,
        );
        if (isCurrent()) {
          setPosition(next);
        }
      } catch {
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
