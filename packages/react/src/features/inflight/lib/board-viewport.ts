import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { fitWindow, type GroupBy, type OrderBy, type Row } from "./derive.js";
import { HOUR, makeScale, MINUTE, ms, type Scale } from "./time.js";
import { loadViewPrefs, saveViewPrefs } from "./view-prefs.js";

const END_LABEL_PX = 150;
const SAVE_VIEW_AFTER_MS = 300;
const PINCH_SENSITIVITY = 0.012;
const clampZoom = (zoom: number) => Math.min(24, Math.max(0.3, zoom));
const gutterWidth = (root: HTMLElement | null) =>
  root ? Number.parseFloat(getComputedStyle(root).getPropertyValue("--gutter")) || 520 : 520;

interface ViewportInput {
  projectKey: string;
  now: number;
  windowStart: string;
  rows: Row[];
}

function useViewportState({ projectKey, now }: ViewportInput) {
  const saved = useMemo(() => loadViewPrefs(projectKey), [projectKey]);
  const [pxPerMin, setPxPerMin] = useState<number | null>(saved ? clampZoom(saved.pxPerMin) : null);
  const [group, setGroup] = useState<GroupBy>(saved?.group ?? "stage");
  const [order, setOrder] = useState<OrderBy>(saved?.order ?? "merge");
  const scrollRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ t: number; offset: number } | null>(
    saved ? { t: now - saved.leftBeforeNowMs, offset: 0 } : null,
  );
  return {
    saved,
    pxPerMin,
    setPxPerMin,
    group,
    setGroup,
    order,
    setOrder,
    scrollRef,
    rootRef,
    anchor,
  };
}
type ViewportState = ReturnType<typeof useViewportState>;

function useViewportGeometry(input: ViewportInput, view: ViewportState) {
  const { now, rows, windowStart } = input;
  const { saved, pxPerMin, setPxPerMin, scrollRef, rootRef, anchor } = view;
  const start = Math.floor(ms(windowStart) / HOUR) * HOUR;
  const fit = useMemo(() => fitWindow(rows, now), [rows, now]);
  const nowAt = (now - fit.from) / (fit.to - fit.from);
  useLayoutEffect(() => {
    if (pxPerMin !== null || !scrollRef.current) {
      return;
    }
    const track = scrollRef.current.clientWidth - gutterWidth(rootRef.current) - END_LABEL_PX;
    setPxPerMin(clampZoom(track / ((fit.to - fit.from) / MINUTE)));
    anchor.current = { t: fit.from, offset: 0 };
  }, [pxPerMin, fit]);
  const end = fit.to + (END_LABEL_PX / (pxPerMin ?? 1)) * MINUTE;
  const scale = useMemo(() => makeScale(start, end, pxPerMin ?? 1), [start, end, pxPerMin]);
  useLayoutEffect(() => {
    if (!anchor.current || !scrollRef.current || pxPerMin === null) {
      return;
    }
    scrollRef.current.scrollLeft = scale.x(anchor.current.t) - anchor.current.offset;
    anchor.current = null;
  }, [scale, pxPerMin]);
  useLayoutEffect(() => {
    if (saved && scrollRef.current) {
      scrollRef.current.scrollTop = saved.scrollTop;
    }
  }, []);
  return { scale, nowAt };
}

function useViewportSaving(input: ViewportInput, view: ViewportState, scale: Scale) {
  const { projectKey, now } = input;
  const { pxPerMin, group, order, scrollRef } = view;
  const save = useEffectEvent(() => {
    const element = scrollRef.current;
    if (!element || pxPerMin === null) {
      return;
    }
    const left = scale.start + (element.scrollLeft / pxPerMin) * MINUTE;
    saveViewPrefs(projectKey, {
      pxPerMin,
      leftBeforeNowMs: now - left,
      scrollTop: element.scrollTop,
      group,
      order,
    });
  });
  useEffect(() => {
    const element = scrollRef.current;
    if (!element) {
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      clearTimeout(timer);
      timer = setTimeout(save, SAVE_VIEW_AFTER_MS);
    };
    element.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(timer);
      element.removeEventListener("scroll", onScroll);
    };
  }, []);
  useEffect(() => {
    save();
  }, [group, order]);
}

function useViewportNavigation(
  input: ViewportInput,
  view: ViewportState,
  geometry: ReturnType<typeof useViewportGeometry>,
) {
  const { now } = input;
  const { pxPerMin, setPxPerMin, scrollRef, rootRef, anchor } = view;
  const { scale, nowAt } = geometry;
  const zoomAt = useCallback(
    (factor: number, clientX?: number) => {
      const element = scrollRef.current;
      if (!element || pxPerMin === null) {
        return;
      }
      const rect = element.getBoundingClientRect();
      const gutter = gutterWidth(rootRef.current);
      const offset =
        (clientX ?? rect.left + gutter + (rect.width - gutter) / 2) - rect.left - gutter;
      anchor.current = {
        t: scale.start + ((element.scrollLeft + offset) / scale.pxPerMin) * MINUTE,
        offset,
      };
      setPxPerMin(clampZoom(pxPerMin * factor));
    },
    [pxPerMin, scale],
  );
  const onWheel = useEffectEvent((event: WheelEvent) => {
    if (!(event.ctrlKey || event.metaKey)) {
      return;
    }
    event.preventDefault();
    zoomAt(Math.exp(-event.deltaY * PINCH_SENSITIVITY), event.clientX);
  });
  useEffect(() => {
    const element = scrollRef.current;
    if (!element) {
      return;
    }
    const listener = (event: WheelEvent) => {
      onWheel(event);
    };
    element.addEventListener("wheel", listener, { passive: false });
    return () => {
      element.removeEventListener("wheel", listener);
    };
  }, []);
  const toNow = useCallback(() => {
    const element = scrollRef.current;
    if (element) {
      element.scrollLeft =
        scale.x(now) - (element.clientWidth - gutterWidth(rootRef.current) - END_LABEL_PX) * nowAt;
    }
  }, [now, scale, nowAt]);
  return { zoomAt, toNow };
}

export function useBoardViewport(input: ViewportInput) {
  const view = useViewportState(input);
  const geometry = useViewportGeometry(input, view);
  useViewportSaving(input, view, geometry.scale);
  const navigation = useViewportNavigation(input, view, geometry);
  return { ...view, ...geometry, ...navigation };
}
