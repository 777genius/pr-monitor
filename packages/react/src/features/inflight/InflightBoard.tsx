import { useCallback, useState } from "react";
import { UNSAFE_PortalProvider } from "react-aria/PortalProvider";
import { DetailPanel } from "./components/DetailPanel.js";
import { RunSheet } from "./components/RunSheet.js";
import { Timeline } from "./components/Timeline.js";
import { TopBar } from "./components/TopBar.js";
import type { InflightBoardProps } from "./lib/board-props.js";
import { useBoardState } from "./lib/board-state.js";
import { ExternalLinkProvider, SessionActionsProvider, SnapshotContext } from "./lib/context.js";

export type { InflightBoardProps } from "./lib/board-props.js";

function BoardPanels({ state }: { state: ReturnType<typeof useBoardState> }) {
  const { selectedRow, runPr, runSpan, snap, now, selection } = state;
  return (
    <>
      {selectedRow && (
        <DetailPanel
          row={selectedRow}
          snap={snap}
          now={now}
          onClose={selection.closePanel}
          onOpenRun={selection.openRun}
        />
      )}
      {runPr && runSpan && (
        <RunSheet pr={runPr} span={runSpan} snap={snap} now={now} onClose={selection.closeRun} />
      )}
    </>
  );
}

function BoardView(props: Readonly<InflightBoardProps>) {
  const state = useBoardState(props);
  const { rootRef } = state;
  const [portalContainer, setPortalContainer] = useState<HTMLDivElement | null>(null);
  const captureRoot = useCallback(
    (element: HTMLDivElement | null) => {
      rootRef.current = element;
      setPortalContainer(element);
    },
    [rootRef],
  );
  const getContainer = useCallback(() => portalContainer, [portalContainer]);
  return (
    <div
      className="inflight-board"
      data-theme="dark"
      ref={captureRoot}
      tabIndex={-1}
      onPointerDown={(event) => {
        const target = event.target as HTMLElement;
        if (!target.closest("button, a, input, textarea, select, [contenteditable=true]")) {
          state.rootRef.current?.focus({ preventScroll: true });
        }
      }}
    >
      <UNSAFE_PortalProvider getContainer={getContainer}>
        <ExternalLinkProvider value={props.onOpenUrl}>
          <SessionActionsProvider value={props.sessionActions ?? null}>
            <SnapshotContext.Provider value={state.snap}>
              <TopBar {...state.topBar} />
              <Timeline {...state.timeline} />
              <BoardPanels state={state} />
            </SnapshotContext.Provider>
          </SessionActionsProvider>
        </ExternalLinkProvider>
      </UNSAFE_PortalProvider>
    </div>
  );
}

/** A project change retires all view state, timers and pending preference saves. */
export function InflightBoard(props: Readonly<InflightBoardProps>) {
  return <BoardView key={props.projectKey} {...props} />;
}
