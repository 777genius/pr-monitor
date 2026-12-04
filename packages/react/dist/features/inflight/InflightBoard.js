import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useState } from "react";
import { UNSAFE_PortalProvider } from "react-aria/PortalProvider";
import { DetailPanel } from "./components/DetailPanel.js";
import { RunSheet } from "./components/RunSheet.js";
import { Timeline } from "./components/Timeline.js";
import { TopBar } from "./components/TopBar.js";
import { useBoardState } from "./lib/board-state.js";
import { ExternalLinkProvider, SessionActionsProvider, SnapshotContext } from "./lib/context.js";
function BoardPanels({ state }) {
    const { selectedRow, runPr, runSpan, snap, now, selection } = state;
    return (_jsxs(_Fragment, { children: [selectedRow && (_jsx(DetailPanel, { row: selectedRow, snap: snap, now: now, onClose: selection.closePanel, onOpenRun: selection.openRun })), runPr && runSpan && (_jsx(RunSheet, { pr: runPr, span: runSpan, snap: snap, now: now, onClose: selection.closeRun }))] }));
}
function BoardView(props) {
    const state = useBoardState(props);
    const { rootRef } = state;
    const [portalContainer, setPortalContainer] = useState(null);
    const captureRoot = useCallback((element) => {
        rootRef.current = element;
        setPortalContainer(element);
    }, [rootRef]);
    const getContainer = useCallback(() => portalContainer, [portalContainer]);
    return (_jsx("div", { className: "inflight-board", "data-theme": "dark", ref: captureRoot, tabIndex: -1, onPointerDown: (event) => {
            const target = event.target;
            if (!target.closest("button, a, input, textarea, select, [contenteditable=true]")) {
                state.rootRef.current?.focus({ preventScroll: true });
            }
        }, children: _jsx(UNSAFE_PortalProvider, { getContainer: getContainer, children: _jsx(ExternalLinkProvider, { value: props.onOpenUrl, children: _jsx(SessionActionsProvider, { value: props.sessionActions ?? null, children: _jsxs(SnapshotContext.Provider, { value: state.snap, children: [_jsx(TopBar, { ...state.topBar }), _jsx(Timeline, { ...state.timeline }), _jsx(BoardPanels, { state: state })] }) }) }) }) }));
}
/** A project change retires all view state, timers and pending preference saves. */
export function InflightBoard(props) {
    return _jsx(BoardView, { ...props }, props.projectKey);
}
//# sourceMappingURL=InflightBoard.js.map