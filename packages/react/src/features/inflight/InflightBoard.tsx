import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import "./inflight.css";
import { expireProductionObservation, findInflightSpan } from "@pr-monitor/core";
import { DetailPanel } from "./components/DetailPanel.js";
import { RunSheet } from "./components/RunSheet.js";
import { Timeline } from "./components/Timeline.js";
import { TopBar } from "./components/TopBar.js";
import { buildRows, deploys, fitWindow, type GroupBy, groupRows, type OrderBy, summarize } from "./lib/derive.js";
import { freshness } from "./lib/freshness.js";
import { ExternalLinkProvider, SnapshotContext } from "./lib/context.js";
import { timeSplit } from "./lib/time-split.js";
import { loadViewPrefs, saveViewPrefs } from "./lib/view-prefs.js";
import { HOUR, makeScale, MINUTE, ms } from "./lib/time.js";
import type { RefreshState, Snapshot } from "./model.js";

/** On load the board shows this much history, so a second display needs no scrolling. */
const MIN_PX_PER_MIN = 0.3;
const MAX_PX_PER_MIN = 24;
/** Trackpad pinch arrives as ctrl+wheel with small deltas; this turns them into a smooth scale factor. */
const PINCH_SENSITIVITY = 0.012;
/** Room kept right of the last expected time for the row's end label ("live in 17m", "lint-python needs a fix"). */
const END_LABEL_PX = 150;
/** Scrolling fires dozens of events a second; the layout is saved once it settles. */
const SAVE_VIEW_AFTER_MS = 300;
/** Demo mode always opens fitted, so screenshots come out the same. */

const gutterWidth = (root: HTMLElement | null) => root ? Number.parseFloat(getComputedStyle(root).getPropertyValue("--gutter")) || 520 : 520;
const clampZoom = (z: number) => Math.min(MAX_PX_PER_MIN, Math.max(MIN_PX_PER_MIN, z));

interface OpenRun {
  pr: number;
  spanKey: string;
}

export interface InflightBoardProps {
  snapshot: Snapshot;
  refresh: RefreshState | null;
  loadError?: string | null;
  onRefresh: () => Promise<void>;
  projectKey: string;
  isActive?: boolean;
  onOpenUrl: (url: string) => void;
}

export function InflightBoard({ snapshot: sourceSnapshot, refresh, loadError = null, onRefresh, projectKey, isActive = true, onOpenUrl }: Readonly<InflightBoardProps>) {
  const now = ms(sourceSnapshot.generatedAt);
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, []);
  const snap = useMemo(() => expireProductionObservation(sourceSnapshot, Math.max(clock, now)), [sourceSnapshot, clock, now]);
  const fresh = freshness(snap, null, clock, loadError);
  const SAVED_VIEW = useMemo(() => loadViewPrefs(projectKey), [projectKey]);
  const split = useMemo(() => timeSplit(snap.prs, now), [snap, now]);
  const [pxPerMin, setPxPerMin] = useState<number | null>(SAVED_VIEW ? clampZoom(SAVED_VIEW.pxPerMin) : null);
  const [group, setGroup] = useState<GroupBy>(SAVED_VIEW?.group ?? "stage");
  const [order, setOrder] = useState<OrderBy>(SAVED_VIEW?.order ?? "merge");
  const [selected, setSelected] = useState<number | null>(null);
  const [run, setRun] = useState<OpenRun | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  // A saved view reopens at the same distance before now; otherwise the first fit below places it.
  const anchor = useRef<{ t: number; offset: number } | null>(SAVED_VIEW ? { t: now - SAVED_VIEW.leftBeforeNowMs, offset: 0 } : null);

  const rows = useMemo(() => buildRows(snap, now), [snap, now]);
  const groups = useMemo(() => groupRows(rows, now, group, order), [rows, now, group, order]);
  const summary = useMemo(() => summarize(rows), [rows]);
  const deployMarks = useMemo(() => deploys(rows), [rows]);
  const ordered = useMemo(() => groups.flatMap((g) => (g.history ? [] : g.rows)), [groups]);
  const start = Math.floor(ms(snap.windowStart) / HOUR) * HOUR;

  // First paint: fit the work in progress, from its oldest start to its last expected live time, to this display.
  const fit = useMemo(() => fitWindow(rows, now), [rows, now]);
  const nowAt = (now - fit.from) / (fit.to - fit.from);
  useLayoutEffect(() => {
    if (pxPerMin !== null || !scrollRef.current) return;
    const track = scrollRef.current.clientWidth - gutterWidth(rootRef.current) - END_LABEL_PX;
    setPxPerMin(clampZoom(track / ((fit.to - fit.from) / MINUTE)));
    anchor.current = { t: fit.from, offset: 0 };
  }, [pxPerMin, fit]);

  // The timeline ends where the last expected live time and its label end; there is nothing to scroll to past that.
  const end = fit.to + (END_LABEL_PX / (pxPerMin ?? 1)) * MINUTE;
  const scale = useMemo(() => makeScale(start, end, pxPerMin ?? 1), [start, end, pxPerMin]);

  useLayoutEffect(() => {
    if (!anchor.current || !scrollRef.current || pxPerMin === null) return;
    scrollRef.current.scrollLeft = scale.x(anchor.current.t) - anchor.current.offset;
    anchor.current = null;
  }, [scale, pxPerMin]);

  useLayoutEffect(() => {
    if (SAVED_VIEW && scrollRef.current) scrollRef.current.scrollTop = SAVED_VIEW.scrollTop;
  }, []);

  const saveView = useEffectEvent(() => {
    const el = scrollRef.current;
    if (!el || pxPerMin === null) return;
    const left = scale.start + (el.scrollLeft / pxPerMin) * MINUTE;
    saveViewPrefs(projectKey, { pxPerMin, leftBeforeNowMs: now - left, scrollTop: el.scrollTop, group, order });
  });
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      clearTimeout(timer);
      timer = setTimeout(saveView, SAVE_VIEW_AFTER_MS);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(timer);
      el.removeEventListener("scroll", onScroll);
    };
  }, []);
  // Grouping and ordering change no scroll position, so they save on their own.
  useEffect(() => saveView(), [group, order]);

  const zoomAt = useCallback(
    (factor: number, clientX?: number) => {
      const el = scrollRef.current;
      if (!el || pxPerMin === null) return;
      const rect = el.getBoundingClientRect();
      const g = gutterWidth(rootRef.current);
      const offset = (clientX ?? rect.left + g + (rect.width - g) / 2) - rect.left - g;
      const t = scale.start + ((el.scrollLeft + offset) / scale.pxPerMin) * MINUTE;
      anchor.current = { t, offset };
      setPxPerMin(clampZoom(pxPerMin * factor));
    },
    [pxPerMin, scale],
  );

  const onWheel = useEffectEvent((e: WheelEvent) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    zoomAt(Math.exp(-e.deltaY * PINCH_SENSITIVITY), e.clientX);
  });
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const listener = (e: WheelEvent) => onWheel(e);
    el.addEventListener("wheel", listener, { passive: false });
    return () => el.removeEventListener("wheel", listener);
  }, []);

  const toNow = useCallback(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = scale.x(now) - (el.clientWidth - gutterWidth(rootRef.current) - END_LABEL_PX) * nowAt;
  }, [now, scale, nowAt]);

  const jump = useCallback((pr: number | null) => {
    setSelected(pr);
    if (pr !== null) scrollRef.current?.querySelector(`[data-pr="${pr}"]`)?.scrollIntoView({ block: "nearest" });
  }, []);
  const toggle = useCallback((pr: number) => setSelected((cur) => (cur === pr ? null : pr)), []);
  const openRun = useCallback((pr: number, spanKey: string) => setRun({ pr, spanKey }), []);

  const onKey = useEffectEvent((e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || !ordered.length) return;
      const i = ordered.findIndex((r) => r.pr.number === selected);
      if (e.key === "j" || e.key === "ArrowDown") jump(ordered[Math.min(ordered.length - 1, i + 1)]!.pr.number);
      else if (e.key === "k" || e.key === "ArrowUp") jump(ordered[Math.max(0, i - 1)]!.pr.number);
      else if (e.key === "Escape") {
        if (run) setRun(null);
        else jump(null);
      } else if (e.key === "n") toNow();
      else if (e.key === "=" || e.key === "+") zoomAt(1.4);
      else if (e.key === "-") zoomAt(1 / 1.4);
      else if (e.key === "g") setGroup((g) => (g === "stage" ? "conversation" : "stage"));
      else return;
      e.preventDefault();
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (!isActive || !target || !rootRef.current?.contains(target)) return;
      if (target.closest("input, textarea, select, [contenteditable=true], button, a")) return;
      onKey(e);
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [isActive]);

  const selectedRow = rows.find((r) => r.pr.number === selected);
  const runPr = run ? rows.find((r) => r.pr.number === run.pr)?.pr : undefined;
  const runSpan = run && runPr ? findInflightSpan(runPr.spans, run.spanKey) : undefined;
  return (
    <div
      className="inflight-board"
      ref={rootRef}
      tabIndex={-1}
      onPointerDown={(event) => {
        const target = event.target as HTMLElement;
        if (!target.closest("button, a, input, textarea, select, [contenteditable=true]"))
          rootRef.current?.focus({ preventScroll: true });
      }}
    >
    <ExternalLinkProvider value={onOpenUrl}>
    <SnapshotContext.Provider value={snap}>
      <TopBar
        summary={summary}
        now={now}
        wall={clock}
        refresh={refresh}
        registry={snap.registry}
        split={split}
        accuracy={snap.accuracy}
        fresh={fresh}
        group={group}
        order={order}
        onGroup={setGroup}
        onOrder={setOrder}
        onZoom={zoomAt}
        onNow={toNow}
        onJump={jump}
        onRefresh={onRefresh}
      />
      <Timeline
        groups={groups}
        deploys={deployMarks}
        scale={scale}
        now={now}
        selected={selected}
        showState={group !== "stage"}
        onSelect={toggle}
        onOpenRun={openRun}
        scrollRef={scrollRef}
        stale={fresh.stale}
      />
      {selectedRow && <DetailPanel row={selectedRow} snap={snap} now={now} onClose={() => jump(null)} onOpenRun={openRun} />}
      {runPr && runSpan && <RunSheet pr={runPr} span={runSpan} snap={snap} now={now} onClose={() => setRun(null)} />}
    </SnapshotContext.Provider>
    </ExternalLinkProvider>
    </div>
  );
}

