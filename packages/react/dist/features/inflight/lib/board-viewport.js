import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, } from "react";
import { fitWindow } from "./derive.js";
import { HOUR, makeScale, MINUTE, ms } from "./time.js";
import { loadViewPrefs, saveViewPrefs } from "./view-prefs.js";
const END_LABEL_PX = 150;
const SAVE_VIEW_AFTER_MS = 300;
const PINCH_SENSITIVITY = 0.012;
const clampZoom = (zoom) => Math.min(24, Math.max(0.3, zoom));
const gutterWidth = (root) => root ? Number.parseFloat(getComputedStyle(root).getPropertyValue("--gutter")) || 520 : 520;
function useViewportState({ projectKey, now }) {
    const saved = useMemo(() => loadViewPrefs(projectKey), [projectKey]);
    const [pxPerMin, setPxPerMin] = useState(saved ? clampZoom(saved.pxPerMin) : null);
    const [group, setGroup] = useState(saved?.group ?? "stage");
    const [order, setOrder] = useState(saved?.order ?? "merge");
    const scrollRef = useRef(null);
    const rootRef = useRef(null);
    const anchor = useRef(saved ? { t: now - saved.leftBeforeNowMs, offset: 0 } : null);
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
function useViewportGeometry(input, view) {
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
function useViewportSaving(input, view, scale) {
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
        let timer;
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
function useViewportNavigation(input, view, geometry) {
    const { now } = input;
    const { pxPerMin, setPxPerMin, scrollRef, rootRef, anchor } = view;
    const { scale, nowAt } = geometry;
    const zoomAt = useCallback((factor, clientX) => {
        const element = scrollRef.current;
        if (!element || pxPerMin === null) {
            return;
        }
        const rect = element.getBoundingClientRect();
        const gutter = gutterWidth(rootRef.current);
        const offset = (clientX ?? rect.left + gutter + (rect.width - gutter) / 2) - rect.left - gutter;
        anchor.current = {
            t: scale.start + ((element.scrollLeft + offset) / scale.pxPerMin) * MINUTE,
            offset,
        };
        setPxPerMin(clampZoom(pxPerMin * factor));
    }, [pxPerMin, scale]);
    const onWheel = useEffectEvent((event) => {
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
        const listener = (event) => {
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
export function useBoardViewport(input) {
    const view = useViewportState(input);
    const geometry = useViewportGeometry(input, view);
    useViewportSaving(input, view, geometry.scale);
    const navigation = useViewportNavigation(input, view, geometry);
    return { ...view, ...geometry, ...navigation };
}
//# sourceMappingURL=board-viewport.js.map