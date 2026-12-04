import { jsx as _jsx } from "react/jsx-runtime";
import { useSnapshot } from "../lib/context.js";
import { ms } from "../lib/time.js";
import { workingOn } from "../lib/tools.js";
import { Hint } from "./Text.js";
import { ActivityTip, MarkerTip, SpanTip } from "./Tips.js";
import { ToolIcon } from "./icons.js";
const LOCAL_MARKERS = new Set(["commit", "gate"]);
/** Short local runs are drawn only when they failed; long ones have their own bar. */
const LONG_LOCAL_MS = 60_000;
export function AgentMark({ row, scale }) {
    const { pr } = row;
    // The agent line is marked with the agent's own logo where it starts, so it reads as "this agent worked here".
    const first = row.sessions
        .flatMap((s) => (s.branchActivity[pr.branch] ?? []).map((b) => ({ s, b, at: ms(b[0]) })))
        .toSorted((a, b) => a.at - b.at)[0];
    return first ? (_jsx(Hint, { content: _jsx(ActivityTip, { session: first.s, burst: first.b, pr: pr }), className: "agent-mark", style: { left: scale.x(first.at) }, children: _jsx(ToolIcon, { tool: first.s.tool, size: 12 }) })) : null;
}
export function TrackActivity({ row, scale }) {
    const { pr } = row;
    return row.sessions.flatMap((s) => (s.branchActivity[pr.branch] ?? []).map((b) => {
        const left = scale.x(ms(b[0]));
        return (_jsx(Hint, { content: _jsx(ActivityTip, { session: s, burst: b, pr: pr }), className: `activity${workingOn(s, pr.branch) && b[1] === s.end ? " activity-live" : ""}`, style: { left, width: Math.max(3, scale.x(ms(b[1])) - left) } }, `${s.id}-${b[0]}`));
    }));
}
export function TrackLocalRuns({ row, scale, now }) {
    const snap = useSnapshot();
    const locals = row.pr.spans.filter((s) => s.kind === "local");
    return locals.map((s) => {
        const left = scale.x(ms(s.start));
        return (_jsx(Hint, { content: _jsx(SpanTip, { span: s, snap: snap, now: now }), className: `local-run${s.outcome === "failure" ? " failed" : ""}`, style: { left, width: Math.max(3, scale.x(ms(s.end)) - left) } }, `l-${s.start}`));
    });
}
export function TrackLocalMarks({ row, scale }) {
    const { pr } = row;
    return pr.markers.flatMap((m) => LOCAL_MARKERS.has(m.kind) && !m.ok && (m.durationMs ?? 0) <= LONG_LOCAL_MS
        ? [
            _jsx(Hint, { content: _jsx(MarkerTip, { marker: m, pr: pr }), className: "tick", style: { left: scale.x(ms(m.at)) } }, `lm-${m.kind}-${m.at}`),
        ]
        : []);
}
//# sourceMappingURL=TrackLocal.js.map