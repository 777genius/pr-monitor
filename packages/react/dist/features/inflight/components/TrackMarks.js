import { jsx as _jsx } from "react/jsx-runtime";
import { hasText } from "../lib/values.js";
import { ms } from "../lib/time.js";
import { Hint } from "./Text.js";
import { MarkerTip } from "./Tips.js";
import { ShippedNoteTip } from "./RowTips.js";
import { NEXT_GAP_PX } from "./TrackForecast.js";
const BAR_MARKERS = new Set([
    "opened",
    "enqueued",
    "ejected",
    "merged",
    "deployed",
]);
export function TrackMarkers({ pr, scale }) {
    return pr.markers.flatMap((m) => BAR_MARKERS.has(m.kind)
        ? [
            _jsx(Hint, { content: _jsx(MarkerTip, { marker: m }), className: `marker marker-${m.kind}`, style: { left: scale.x(ms(m.at)) } }, `${m.kind}-${m.at}`),
        ]
        : []);
}
export function TrackShipped({ layout, scale }) {
    const { shipped, end } = layout;
    if (!hasText(shipped)) {
        return null;
    }
    return (_jsx(Hint, { content: _jsx(ShippedNoteTip, {}), className: "shipped-note num", style: { left: scale.x(end) + NEXT_GAP_PX }, children: shipped }));
}
//# sourceMappingURL=TrackMarks.js.map