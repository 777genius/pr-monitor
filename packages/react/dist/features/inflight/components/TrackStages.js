import { jsx as _jsx } from "react/jsx-runtime";
import { inflightSpanKey } from "@pr-monitor/core";
import { useSnapshot } from "../lib/context.js";
import { STAGE_INK } from "../lib/stage.js";
import { hasText } from "../lib/values.js";
import { Hint } from "./Text.js";
import { ProgressPill } from "./ProgressPill.js";
import { StatusTip } from "./RowTips.js";
import { ForecastTip, SpanTip } from "./Tips.js";
import { fit, labelRoom, labels, spanStyle } from "./track-segments.js";
export function TrackStage({ span: s, row, scale, now, layout, onOpenRun, }) {
    const { pr, forecast } = row;
    const snap = useSnapshot();
    const { live, liveContinues, restWidth, restLabel } = layout;
    const style = spanStyle(s, scale, now);
    const pill = s === live && liveContinues;
    // In a pill the elapsed label may use the whole pill, less the room its remaining-time label takes at the end.
    const label = fit(labels(s, now), pill ? style.width + restWidth - labelRoom(restLabel) : style.width);
    const openable = Boolean(s.lanes?.length);
    return (_jsx(Hint, { content: pill ? (_jsx(ForecastTip, { forecast: forecast, pr: pr, snap: snap, now: now })) : (_jsx(SpanTip, { span: s, snap: snap, now: now })), className: `seg seg-${s.outcome}${pill ? " seg-pill" : ""}${openable ? " openable" : ""}${!hasText(s.end) && forecast.overdueBy ? " running-long" : ""}`, style: pill
            ? {
                ...style,
                width: style.width + restWidth,
                "--pill-fill": style.backgroundColor,
                backgroundColor: "transparent",
            }
            : style, onClick: openable
            ? (e) => {
                e.stopPropagation();
                onOpenRun(pr.number, inflightSpanKey(s));
            }
            : undefined, children: pill ? (_jsx(ProgressPill, { doneWidth: style.width, doneLabel: label, restLabel: restLabel })) : (hasText(label) && _jsx("span", { className: "seg-label num", children: label })) }));
}
export function TrackWait({ row, scale, layout }) {
    const { wait, waitContinues, waitDone, restWidth, restLabel } = layout;
    if (!wait) {
        return null;
    }
    return (_jsx(Hint, { content: _jsx(StatusTip, { row: row }), className: `seg seg-wait${waitContinues ? " seg-pill" : ""}`, style: waitContinues
            ? {
                left: scale.x(wait.start),
                width: Math.max(3, waitDone) + restWidth,
                "--pill-fill": "var(--stage-wait)",
                color: STAGE_INK.queue,
            }
            : { left: scale.x(wait.start), width: Math.max(3, waitDone) }, children: waitContinues ? (_jsx(ProgressPill, { doneWidth: Math.max(3, waitDone), doneLabel: fit(wait.labels, Math.max(3, waitDone) + restWidth - labelRoom(restLabel)), restLabel: restLabel })) : (hasText(fit(wait.labels, waitDone)) && (_jsx("span", { className: "seg-label num", children: fit(wait.labels, waitDone) }))) }));
}
//# sourceMappingURL=TrackStages.js.map