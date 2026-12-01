import { useEffect, useMemo, useRef, useState } from "react";
import { buildFlow } from "../lib/flow.js";
import { hasText } from "../lib/values.js";
import type { Pr, Snapshot, Span } from "../model.js";
import { RunGraph } from "./RunGraph.js";
import { RunSheetHeader } from "./RunSheetHeader.js";

interface Props {
  pr: Pr;
  span: Span;
  snap: Snapshot;
  now: number;
  onClose: () => void;
}

/** Lineage highlighting waits for the pointer to settle, so scrolling past nodes never repaints the whole graph. */
const FOCUS_SETTLE_MS = 120;

function clearFocusTimer(timer: number | null) {
  if (timer !== null) {
    window.clearTimeout(timer);
  }
}

function useRestoreTriggerFocus() {
  useEffect(() => {
    const trigger = document.activeElement;
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, []);
}

export function RunSheet({ pr, span, snap, now, onClose }: Props) {
  useRestoreTriggerFocus();
  const flow = useMemo(
    () => buildFlow(span, snap.workflow, snap.jobDurations, now),
    [span, snap, now],
  );
  const [focus, setFocus] = useState<string | null>(null);
  const settle = useRef<number | null>(null);
  const onFocus = useMemo(
    () => (id: string | null) => {
      clearFocusTimer(settle.current);
      settle.current = window.setTimeout(
        () => {
          setFocus(id);
        },
        hasText(id) ? FOCUS_SETTLE_MS : 0,
      );
    },
    [],
  );
  useEffect(
    () => () => {
      clearFocusTimer(settle.current);
    },
    [],
  );
  return (
    <section className="sheet" aria-label="Run graph">
      <RunSheetHeader pr={pr} span={span} flow={flow} now={now} onClose={onClose} />
      <RunGraph flow={flow} now={now} focus={focus} onFocus={onFocus} />
    </section>
  );
}
