import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from "react";
import { buildFlow } from "../lib/flow.js";
import { hasText } from "../lib/values.js";
import { RunGraph } from "./RunGraph.js";
import { RunSheetHeader } from "./RunSheetHeader.js";
/** Lineage highlighting waits for the pointer to settle, so scrolling past nodes never repaints the whole graph. */
const FOCUS_SETTLE_MS = 120;
function clearFocusTimer(timer) {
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
export function RunSheet({ pr, span, snap, now, onClose }) {
    useRestoreTriggerFocus();
    const flow = useMemo(() => buildFlow(span, snap.workflow, snap.jobDurations, now), [span, snap, now]);
    const [focus, setFocus] = useState(null);
    const settle = useRef(null);
    const onFocus = useMemo(() => (id) => {
        clearFocusTimer(settle.current);
        settle.current = window.setTimeout(() => {
            setFocus(id);
        }, hasText(id) ? FOCUS_SETTLE_MS : 0);
    }, []);
    useEffect(() => () => {
        clearFocusTimer(settle.current);
    }, []);
    return (_jsxs("section", { className: "sheet", "aria-label": "Run graph", children: [_jsx(RunSheetHeader, { pr: pr, span: span, flow: flow, now: now, onClose: onClose }), _jsx(RunGraph, { flow: flow, now: now, focus: focus, onFocus: onFocus })] }));
}
//# sourceMappingURL=RunSheet.js.map