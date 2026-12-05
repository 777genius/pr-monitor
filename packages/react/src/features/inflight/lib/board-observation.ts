import { INFLIGHT_RECORD_EVERY_MS } from "@pr-monitor/core";
import { useEffect, useRef, type RefObject } from "react";
import type { InflightBoardProps } from "./board-props.js";
import type { Row } from "./derive.js";

const clipsOverflow = /^(auto|scroll|hidden|clip|overlay)$/;

/** A row must intersect the window and every ancestor that actually clips that axis. */
export function isForecastVisible(element: HTMLElement): boolean {
  const view = element.ownerDocument.defaultView;
  if (
    !view ||
    element.getClientRects().length === 0 ||
    element.closest("[hidden], [aria-hidden=true], .section.collapsed")
  ) {
    return false;
  }
  const style = view.getComputedStyle(element);
  if (style.visibility === "hidden" || style.visibility === "collapse") {
    return false;
  }
  const bounds = element.getBoundingClientRect();
  let left = Math.max(bounds.left, 0);
  let right = Math.min(bounds.right, view.innerWidth);
  let top = Math.max(bounds.top, 0);
  let bottom = Math.min(bounds.bottom, view.innerHeight);
  for (let ancestor: HTMLElement | null = element; ancestor; ancestor = ancestor.parentElement) {
    const ancestorStyle = view.getComputedStyle(ancestor);
    if (ancestorStyle.display === "none" || ancestorStyle.opacity === "0") {
      return false;
    }
    if (ancestor === element || ancestorStyle.display === "contents") {
      continue;
    }
    const clipX = clipsOverflow.test(ancestorStyle.overflowX);
    const clipY = clipsOverflow.test(ancestorStyle.overflowY);
    if (clipX || clipY) {
      const box = ancestor.getBoundingClientRect();
      const scaleX = ancestor.offsetWidth > 0 ? box.width / ancestor.offsetWidth : 1;
      const scaleY = ancestor.offsetHeight > 0 ? box.height / ancestor.offsetHeight : 1;
      const clipLeft = box.left + ancestor.clientLeft * scaleX;
      const clipTop = box.top + ancestor.clientTop * scaleY;
      if (clipX) {
        left = Math.max(left, clipLeft);
        right = Math.min(right, clipLeft + ancestor.clientWidth * scaleX);
      }
      if (clipY) {
        top = Math.max(top, clipTop);
        bottom = Math.min(bottom, clipTop + ancestor.clientHeight * scaleY);
      }
    }
  }
  return right > left && bottom > top;
}

function visibleForecasts(root: HTMLElement, rows: Row[]): number[] {
  return rows
    .filter((row) => {
      if (row.forecast.segments.length === 0) {
        return false;
      }
      const element = root.querySelector<HTMLElement>(`[data-pr="${row.pr.number}"]`);
      return element !== null && isForecastVisible(element);
    })
    .map((row) => row.pr.number)
    .slice(0, 1000);
}

/** An acknowledgement carries identities/clocks only; the host independently reproduces the forecast. */
export function useBoardObservation(input: {
  props: Readonly<InflightBoardProps>;
  root: RefObject<HTMLDivElement | null>;
  rows: Row[];
  clock: number;
  stale: boolean;
}) {
  const last = useRef(-Infinity);
  const { props, root, rows, clock, stale } = input;
  const generation = props.projectionGeneration;
  useEffect(() => {
    if (
      !generation ||
      !props.onProjectionDisplayed ||
      props.isActive === false ||
      stale ||
      document.hidden ||
      !root.current
    ) {
      return;
    }
    const displayedAt = Math.max(clock, generation.effectiveAt);
    if (displayedAt - last.current < INFLIGHT_RECORD_EVERY_MS) {
      return;
    }
    const prs = visibleForecasts(root.current, rows);
    if (prs.length === 0) {
      return;
    }
    last.current = displayedAt;
    props.onProjectionDisplayed({ ...generation, displayedAt, prs });
  }, [generation, props.onProjectionDisplayed, props.isActive, root, rows, clock, stale]);
}
