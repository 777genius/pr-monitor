import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { inflightSpanKey } from "@pr-monitor/core";
import { failedLanes } from "../lib/derive.js";
import { STAGE_INK } from "../lib/stage.js";
import { formatClock, formatDuration, formatEta, ms } from "../lib/time.js";
import { hasNonZeroNumber, hasText } from "../lib/values.js";
import { Hint, PrLink } from "./Text.js";
import { TextTip } from "./Tips.js";
import { spanStatistics } from "../lib/span-statistics.js";
function StageBar({ span, snap, now, longest }) {
    const took = (hasText(span.end) ? ms(span.end) : now) - ms(span.start);
    const usual = spanStatistics(span, snap).median * 1000;
    const color = span.outcome === "failure" ? "var(--danger)" : STAGE_INK[span.kind];
    return (_jsxs("span", { className: "stage-bar", children: [_jsx("span", { className: "stage-fill", style: { width: `${Math.max(2, (took / longest) * 100)}%`, background: color } }), hasNonZeroNumber(usual) && (_jsx(Hint, { content: _jsx(TextTip, { text: `The tick is the usual time: ${formatDuration(usual)}` }), className: "stage-usual", style: { left: `${Math.min(100, (usual / longest) * 100)}%` } }))] }));
}
function versusUsual(span, snap, now) {
    const usual = spanStatistics(span, snap).median;
    if (usual <= 0 || span.outcome === "cancelled" || span.outcome === "failure") {
        return null;
    }
    const diff = (hasText(span.end) ? ms(span.end) : now) - ms(span.start) - usual * 1000;
    if (Math.abs(diff) < 60_000) {
        return "as usual";
    }
    return diff > 0 ? `${formatDuration(diff)} slower` : `${formatDuration(-diff)} faster`;
}
function ForecastStep({ segment: f, now }) {
    return (_jsx("li", { className: "forecast", children: _jsxs("div", { className: "path-item", children: [_jsx("span", { className: "path-dot hollow", style: { borderColor: STAGE_INK[f.kind] } }), _jsx("span", { className: "path-main", children: _jsxs("span", { className: "path-line", children: [_jsx("span", { className: "path-label muted", children: f.kind === "verify"
                                    ? "Build"
                                    : f.kind === "deploy"
                                        ? "Live"
                                        : f.kind === "queue"
                                            ? "Merges"
                                            : "Checks finish" }), _jsx("span", { className: "path-time num", children: formatEta(f.end, now) })] }) })] }) }));
}
function StageSummary({ span: s, snap, now }) {
    const lanes = failedLanes(s);
    const usual = versusUsual(s, snap, now);
    return (_jsxs("span", { className: "path-sub", children: [s.outcome === "failure" && (_jsxs("span", { className: "tone-danger", children: ["failed in ", lanes.slice(0, 3).join(", ") || "the run"] })), s.outcome === "cancelled" && (_jsx("span", { children: s.current === undefined ? "replaced by a newer push" : "cancelled" })), s.outcome === "running" && (_jsx("span", { children: s.kind === "ready" ? "checks passed, not in the queue yet" : "running now" })), s.behindPr !== undefined && (_jsxs("span", { children: ["behind ", _jsx(PrLink, { n: s.behindPr })] })), hasText(usual) && _jsx("span", { children: usual }), Boolean(s.lanes?.length) && _jsx("span", { className: "path-open", children: "view run graph" })] }));
}
function StageBody({ span: s, snap, now, longest }) {
    return (_jsxs(_Fragment, { children: [_jsx("span", { className: "path-dot", style: { background: s.outcome === "failure" ? "var(--danger)" : STAGE_INK[s.kind] } }), _jsxs("span", { className: "path-main", children: [_jsxs("span", { className: "path-line", children: [_jsx("span", { className: `path-label${s.outcome === "cancelled" ? " muted" : ""}`, children: s.label }), _jsxs("span", { className: "path-time num", children: [formatClock(ms(s.start)), " \u00B7", " ", formatDuration((hasText(s.end) ? ms(s.end) : now) - ms(s.start))] })] }), _jsx(StageBar, { span: s, snap: snap, now: now, longest: longest }), _jsx(StageSummary, { span: s, snap: snap, now: now })] })] }));
}
function PathStep({ pr, onOpenRun, ...stage }) {
    const body = _jsx(StageBody, { ...stage });
    return (_jsx("li", { children: hasNonZeroNumber(stage.span.lanes?.length) ? (_jsx("button", { type: "button", className: "path-item", onClick: () => {
                onOpenRun(pr, inflightSpanKey(stage.span));
            }, children: body })) : (_jsx("div", { className: "path-item", children: body })) }));
}
export function DetailPath({ row, snap, now, onOpenRun, }) {
    const path = row.pr.spans.filter((s) => s.kind !== "local");
    const longest = Math.max(...path.map((s) => (hasText(s.end) ? ms(s.end) : now) - ms(s.start)), 1);
    return (_jsxs("section", { children: [_jsx("h3", { children: "Path to production" }), _jsxs("ol", { className: "path", children: [row.forecast.segments.toReversed().map((f) => (_jsx(ForecastStep, { segment: f, now: now }, `f-${f.kind}`))), path.toReversed().map((s) => (_jsx(PathStep, { pr: row.pr.number, span: s, snap: snap, now: now, longest: longest, onOpenRun: onOpenRun }, inflightSpanKey(s))))] })] }));
}
//# sourceMappingURL=DetailPath.js.map