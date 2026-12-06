import {
  computePosition,
  type ComputePositionReturn,
  flip,
  offset,
  type Placement,
  platform,
  shift,
  size,
} from "@floating-ui/dom";

export interface BoardTooltipPosition {
  x: number;
  top: number | undefined;
  bottom: number | undefined;
  placement: Placement;
  anchor: string;
  overflow: "auto" | "visible";
}

async function containingHeight(overlay: HTMLDivElement) {
  const offsetParent = await platform.getOffsetParent(overlay);
  if (!("clientHeight" in offsetParent)) {
    return overlay.ownerDocument.documentElement.clientHeight;
  }
  const style = overlay.ownerDocument.defaultView?.getComputedStyle(offsetParent);
  if (style === undefined) {
    return offsetParent.clientHeight;
  }
  const adjustment =
    style.boxSizing === "border-box"
      ? -Number.parseFloat(style.borderTopWidth) - Number.parseFloat(style.borderBottomWidth)
      : Number.parseFloat(style.paddingTop) + Number.parseFloat(style.paddingBottom);
  const paddingHeight = Number.parseFloat(style.height) + adjustment;
  // Restore the fractional padding-box height while retaining native scrollbar exclusion.
  return Number.isFinite(paddingHeight)
    ? offsetParent.clientHeight + paddingHeight - Math.round(paddingHeight)
    : offsetParent.clientHeight;
}

async function tooltipInsets(position: ComputePositionReturn, overlay: HTMLDivElement) {
  const height = await containingHeight(overlay);
  return {
    // React Aria floors the primary CSS edge, and anchors a top tooltip by bottom.
    top: position.placement === "top" ? undefined : Math.floor(position.y),
    bottom:
      position.placement === "top"
        ? Math.floor(height - position.y - overlay.offsetHeight)
        : undefined,
    overflow:
      overlay.scrollWidth > overlay.clientWidth || overlay.scrollHeight > overlay.clientHeight
        ? ("auto" as const)
        : ("visible" as const),
  };
}

/** Retain source layout metrics while keeping the board's collision constraints. */
export async function computeBoardTooltipLayout(
  target: Element,
  overlay: HTMLDivElement,
  constraints: { boundary: Element[]; widthCap: number },
  isCurrent: () => boolean,
): Promise<BoardTooltipPosition> {
  const collision = { boundary: constraints.boundary, padding: 12 };
  let anchor = "";
  overlay.style.removeProperty("max-width");
  overlay.style.removeProperty("max-height");
  const position = await computePosition(target, overlay, {
    placement: "top",
    strategy: "absolute",
    platform: {
      ...platform,
      getDimensions: () => ({ width: overlay.offsetWidth, height: overlay.offsetHeight }),
    },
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
  return {
    x: position.x,
    placement: position.placement,
    anchor,
    ...(await tooltipInsets(position, overlay)),
  };
}
