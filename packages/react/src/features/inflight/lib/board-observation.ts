import { INFLIGHT_RECORD_EVERY_MS } from "@pr-monitor/core";
import { useEffect, useRef, type RefObject } from "react";
import type { InflightBoardProps } from "./board-props.js";
import type { Row } from "./derive.js";

function visibleForecasts(root: HTMLElement, rows: Row[]): number[] {
  const viewport = (root.querySelector(".scroller") ?? root).getBoundingClientRect();
  return rows
    .filter((row) => {
      if (row.forecast.segments.length === 0) {
        return false;
      }
      const element = root.querySelector<HTMLElement>(`[data-pr="${row.pr.number}"]`);
      if (!element || element.closest("[hidden], [aria-hidden=true], .section.collapsed")) {
        return false;
      }
      const bounds = element.getBoundingClientRect();
      return (
        element.getClientRects().length > 0 &&
        bounds.height > 0 &&
        bounds.bottom > viewport.top &&
        bounds.top < viewport.bottom
      );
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
