import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { memo } from "react";
import { inflightSpanKey } from "@pr-monitor/core";
import { TrackForecast, TrackNext } from "./TrackForecast.js";
import { AgentMark, TrackActivity, TrackLocalMarks, TrackLocalRuns } from "./TrackLocal.js";
import { TrackMarkers, TrackShipped } from "./TrackMarks.js";
import { TrackStage, TrackWait } from "./TrackStages.js";
import { trackLayout } from "./track-layout.js";
export const Track = memo(function Track({ row, scale, now, history, onOpenRun }) {
    const layout = trackLayout(row, scale, now);
    const barLeft = scale.x(layout.start);
    const view = { row, scale, now, layout };
    return (_jsxs("div", { className: `track${history ? " history" : ""}`, style: { width: scale.width }, children: [_jsx("div", { className: `bar bar-${row.pr.state}`, style: { left: barLeft, width: Math.max(4, scale.x(layout.end) - barLeft) } }), layout.stages.map((s) => (_jsx(TrackStage, { ...view, span: s, onOpenRun: onOpenRun }, inflightSpanKey(s)))), _jsx(TrackWait, { ...view }), _jsx(TrackForecast, { ...view }), !history && _jsx(TrackNext, { ...view }), _jsx(TrackMarkers, { pr: row.pr, scale: scale }), !history && _jsx(AgentMark, { row: row, scale: scale }), _jsx(TrackShipped, { ...view }), !history && _jsx(TrackActivity, { row: row, scale: scale }), !history && _jsx(TrackLocalRuns, { ...view }), !history && _jsx(TrackLocalMarks, { row: row, scale: scale })] }));
});
//# sourceMappingURL=Track.js.map