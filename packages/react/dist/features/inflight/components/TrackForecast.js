import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { CheckmarkCircle02Icon, Globe02Icon } from "@theexperiencecompany/gaia-icons/solid-rounded";
import { useSnapshot } from "../lib/context.js";
import { STAGE_INK } from "../lib/stage.js";
import { hasNonZeroNumber, hasText } from "../lib/values.js";
import { Hint } from "./Text.js";
import { StatusTip } from "./RowTips.js";
import { ForecastTip } from "./Tips.js";
import { fit, partLabels, projectionParts } from "./track-segments.js";
export const NEXT_GAP_PX = 10;
export function TrackForecast({ row, scale, now, layout }) {
    const { pr, forecast } = row;
    const snap = useSnapshot();
    const { projEnd, projFrom, liveContinues, waitContinues } = layout;
    if (forecast.segments.length === 0 || projEnd === null) {
        return null;
    }
    return (_jsxs(_Fragment, { children: [projEnd > projFrom && (_jsx(Hint, { content: _jsx(ForecastTip, { forecast: forecast, pr: pr, snap: snap, now: now }), className: "projection", style: {
                    left: scale.x(projFrom),
                    width: Math.max(6, scale.x(projEnd) - scale.x(projFrom)),
                }, children: projectionParts(forecast.segments).map((f, i, parts) => {
                    // The first part is already drawn as the rest of the stage's pill.
                    if (i === 0 && (liveContinues || waitContinues)) {
                        return null;
                    }
                    const width = Math.max(3, scale.x(f.end) - scale.x(f.start));
                    // A lone part's length is the "live in" figure right after it; only a split needs its parts named.
                    const label = parts.length > 1 ? fit(partLabels(f, i === 0), width) : null;
                    return (_jsx("span", { className: `proj-part${f.overdue ? " overdue" : ""}`, style: {
                            left: scale.x(f.start) - scale.x(projFrom),
                            width,
                            color: STAGE_INK[f.kind],
                        }, children: hasText(label) && _jsx("span", { className: "proj-label", children: label }) }, f.kind));
                }) })), _jsx(Hint, { content: _jsx(ForecastTip, { forecast: forecast, pr: pr, snap: snap, now: now }), className: `proj-end${hasNonZeroNumber(forecast.landsAt) ? " live" : ""}`, style: { left: scale.x(projEnd) }, children: hasNonZeroNumber(forecast.landsAt) ? (_jsx(Globe02Icon, { size: 12 })) : (_jsx(CheckmarkCircle02Icon, { size: 12 })) })] }));
}
export function TrackNext({ row, scale, layout }) {
    const { status } = row;
    const { tailEnd, projEnd } = layout;
    if (!hasText(status.next) || tailEnd === null) {
        return null;
    }
    return (_jsx(Hint, { content: _jsx(StatusTip, { row: row }), className: `rail-next tone-${status.tone}`, style: { left: scale.x(tailEnd) + NEXT_GAP_PX + (projEnd !== null ? 10 : 0) }, children: status.next }));
}
//# sourceMappingURL=TrackForecast.js.map