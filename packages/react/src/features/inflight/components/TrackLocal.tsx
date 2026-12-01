import { useSnapshot } from "../lib/context.js";
import type { Row } from "../lib/derive.js";
import { ms, type Scale } from "../lib/time.js";
import { workingOn } from "../lib/tools.js";
import type { Marker } from "../model.js";
import { Hint } from "./Text.js";
import { ActivityTip, MarkerTip, SpanTip } from "./Tips.js";
import { ToolIcon } from "./icons.js";
import type { TrackViewProps } from "./track-layout.js";

const LOCAL_MARKERS = new Set<Marker["kind"]>(["commit", "gate"]);
/** Short local runs are drawn only when they failed; long ones have their own bar. */
const LONG_LOCAL_MS = 60_000;

export function AgentMark({ row, scale }: { row: Row; scale: Scale }) {
  const { pr } = row;
  // The agent line is marked with the agent's own logo where it starts, so it reads as "this agent worked here".
  const first = row.sessions
    .flatMap((s) => (s.branchActivity[pr.branch] ?? []).map((b) => ({ s, b, at: ms(b[0]) })))
    .toSorted((a, b) => a.at - b.at)[0];
  return first ? (
    <Hint
      content={<ActivityTip session={first.s} burst={first.b} pr={pr} />}
      className="agent-mark"
      style={{ left: scale.x(first.at) }}
    >
      <ToolIcon tool={first.s.tool} size={12} />
    </Hint>
  ) : null;
}

export function TrackActivity({ row, scale }: { row: Row; scale: Scale }) {
  const { pr } = row;
  return row.sessions.flatMap((s) =>
    (s.branchActivity[pr.branch] ?? []).map((b) => {
      const left = scale.x(ms(b[0]));
      return (
        <Hint
          key={`${s.id}-${b[0]}`}
          content={<ActivityTip session={s} burst={b} pr={pr} />}
          className={`activity${workingOn(s, pr.branch) && b[1] === s.end ? " activity-live" : ""}`}
          style={{ left, width: Math.max(3, scale.x(ms(b[1])) - left) }}
        />
      );
    }),
  );
}

export function TrackLocalRuns({ row, scale, now }: TrackViewProps) {
  const snap = useSnapshot();
  const locals = row.pr.spans.filter((s) => s.kind === "local");
  return locals.map((s) => {
    const left = scale.x(ms(s.start));
    return (
      <Hint
        key={`l-${s.start}`}
        content={<SpanTip span={s} snap={snap} now={now} />}
        className={`local-run${s.outcome === "failure" ? " failed" : ""}`}
        style={{ left, width: Math.max(3, scale.x(ms(s.end!)) - left) }}
      />
    );
  });
}

export function TrackLocalMarks({ row, scale }: { row: Row; scale: Scale }) {
  const { pr } = row;
  return pr.markers.flatMap((m) =>
    LOCAL_MARKERS.has(m.kind) && !m.ok && (m.durationMs ?? 0) <= LONG_LOCAL_MS
      ? [
          <Hint
            key={`lm-${m.kind}-${m.at}`}
            content={<MarkerTip marker={m} pr={pr} />}
            className="tick"
            style={{ left: scale.x(ms(m.at)) }}
          />,
        ]
      : [],
  );
}
