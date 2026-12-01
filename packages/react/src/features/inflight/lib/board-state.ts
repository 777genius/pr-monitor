import { expireProductionObservation, findInflightSpan } from "@pr-monitor/core";
import { useCallback, useEffect, useEffectEvent, useMemo, useState } from "react";
import type { InflightBoardProps } from "./board-props.js";
import { useBoardViewport } from "./board-viewport.js";
import { useBoardObservation } from "./board-observation.js";
import { buildRows, deploys, groupRows, summarize, type Row } from "./derive.js";
import { freshness } from "./freshness.js";
import { timeSplit } from "./time-split.js";
import { ms } from "./time.js";

interface OpenRun {
  pr: number;
  spanKey: string;
}
type Viewport = ReturnType<typeof useBoardViewport>;

function useBoardData(props: Readonly<InflightBoardProps>) {
  const now = ms(props.snapshot.generatedAt);
  const [liveClock, setClock] = useState(() => Date.now());
  useEffect(() => {
    if (props.clock !== undefined || props.isActive === false) {
      return;
    }
    const timer = setInterval(() => {
      setClock(Date.now());
    }, 5_000);
    return () => {
      clearInterval(timer);
    };
  }, [props.clock, props.isActive]);
  const clock = props.clock ?? liveClock;
  const snap = useMemo(
    () => expireProductionObservation(props.snapshot, Math.max(clock, now)),
    [props.snapshot, clock, now],
  );
  const fresh = freshness(snap, null, clock, props.loadError ?? null);
  const split = useMemo(() => timeSplit(snap.prs, now), [snap, now]);
  const rows = useMemo(() => buildRows(snap, now), [snap, now]);
  const summary = useMemo(() => summarize(rows), [rows]);
  const deployMarks = useMemo(() => deploys(rows), [rows]);
  return { now, clock, snap, fresh, split, rows, summary, deployMarks };
}

function useBoardSelection(view: Viewport) {
  const [selected, setSelected] = useState<number | null>(null);
  const [run, setRun] = useState<OpenRun | null>(null);
  const jump = useCallback(
    (pr: number | null) => {
      setSelected(pr);
      if (pr !== null) {
        view.scrollRef.current
          ?.querySelector(`[data-pr="${pr}"]`)
          ?.scrollIntoView({ block: "nearest" });
      }
    },
    [view.scrollRef],
  );
  const toggle = useCallback((pr: number) => {
    setSelected((current) => (current === pr ? null : pr));
  }, []);
  const openRun = useCallback((pr: number, spanKey: string) => {
    setRun({ pr, spanKey });
  }, []);
  const closeRun = useCallback(() => {
    setRun(null);
  }, []);
  const closePanel = useCallback(() => {
    jump(null);
  }, [jump]);
  return { selected, run, jump, toggle, openRun, closeRun, closePanel };
}
type Selection = ReturnType<typeof useBoardSelection>;

function acceptsBoardKey(event: KeyboardEvent, active: boolean, root: HTMLElement | null) {
  const target = event.target;
  if (event.defaultPrevented || !active || !(target instanceof HTMLElement)) {
    return false;
  }
  if (root?.contains(target) !== true) {
    return false;
  }
  return (
    event.key === "Escape" ||
    target.closest("input, textarea, select, [contenteditable=true]") === null
  );
}

function useBoardKeyboard(input: {
  active: boolean;
  ordered: Row[];
  view: Viewport;
  selection: Selection;
}) {
  const { active, ordered, view, selection } = input;
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      (ordered.length === 0 && event.key !== "Escape")
    ) {
      return;
    }
    const index = ordered.findIndex((row) => row.pr.number === selection.selected);
    if (event.key === "j" || event.key === "ArrowDown") {
      selection.jump(ordered[Math.min(ordered.length - 1, index + 1)]!.pr.number);
    } else if (event.key === "k" || event.key === "ArrowUp") {
      selection.jump(ordered[Math.max(0, index - 1)]!.pr.number);
    } else if (event.key === "Escape") {
      if (selection.run) {
        selection.closeRun();
      } else {
        selection.closePanel();
      }
    } else if (event.key === "n") {
      view.toNow();
    } else if (event.key === "=" || event.key === "+") {
      view.zoomAt(1.4);
    } else if (event.key === "-") {
      view.zoomAt(1 / 1.4);
    } else if (event.key === "g") {
      view.setGroup((group) => (group === "stage" ? "conversation" : "stage"));
    } else {
      return;
    }
    event.preventDefault();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (acceptsBoardKey(event, active, view.rootRef.current)) {
        onKey(event);
      }
    };
    window.addEventListener("keydown", listener);
    return () => {
      window.removeEventListener("keydown", listener);
    };
  }, [active]);
}

function topBarProps(
  props: Readonly<InflightBoardProps>,
  data: ReturnType<typeof useBoardData>,
  view: Viewport,
  selection: Selection,
) {
  return {
    summary: data.summary,
    now: data.now,
    wall: data.clock,
    refresh: props.refresh,
    registry: data.snap.registry,
    split: data.split,
    accuracy: data.snap.accuracy,
    fresh: data.fresh,
    group: view.group,
    order: view.order,
    onGroup: view.setGroup,
    onOrder: view.setOrder,
    onZoom: view.zoomAt,
    onNow: view.toNow,
    onJump: selection.jump,
    onRefresh: props.onRefresh,
  };
}

export function useBoardState(props: Readonly<InflightBoardProps>) {
  const data = useBoardData(props);
  const view = useBoardViewport({
    projectKey: props.projectKey,
    now: data.now,
    windowStart: data.snap.windowStart,
    rows: data.rows,
  });
  const selection = useBoardSelection(view);
  useBoardObservation({
    props,
    root: view.rootRef,
    rows: data.rows,
    clock: data.clock,
    stale: data.fresh.stale,
  });
  const groups = useMemo(
    () => groupRows(data.rows, data.now, view.group, view.order),
    [data.rows, data.now, view.group, view.order],
  );
  const ordered = useMemo(
    () => groups.flatMap((group) => (group.history ? [] : group.rows)),
    [groups],
  );
  useBoardKeyboard({ active: props.isActive !== false, ordered, view, selection });
  const selectedRow = data.rows.find((row) => row.pr.number === selection.selected);
  const runPr = selection.run
    ? data.rows.find((row) => row.pr.number === selection.run?.pr)?.pr
    : undefined;
  const runSpan =
    selection.run && runPr ? findInflightSpan(runPr.spans, selection.run.spanKey) : undefined;
  return {
    rootRef: view.rootRef,
    snap: data.snap,
    now: data.now,
    selectedRow,
    runPr,
    runSpan,
    selection,
    topBar: topBarProps(props, data, view, selection),
    timeline: {
      groups,
      deploys: data.deployMarks,
      scale: view.scale,
      now: data.now,
      selected: selection.selected,
      showState: view.group !== "stage",
      onSelect: selection.toggle,
      onOpenRun: selection.openRun,
      scrollRef: view.scrollRef,
      stale: data.fresh.stale,
    },
  };
}
