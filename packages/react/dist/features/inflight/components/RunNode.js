import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { hasNonZeroNumber, hasText } from "../lib/values.js";
import { AlertCircleIcon, CheckmarkCircle02Icon, Clock01Icon, Loading03Icon, MinusSignCircleIcon, } from "@theexperiencecompany/gaia-icons/solid-rounded";
import { memo } from "react";
import { useOpenUrl } from "../lib/context.js";
import { formatDuration } from "../lib/time.js";
import { Hint, Truncate } from "./Text.js";
import { NodeTip } from "./Tips.js";
import { NODE_W, NODE_H, nodeDuration } from "./run-geometry.js";
function NodeIcon({ status }) {
    if (status === "success") {
        return _jsx(CheckmarkCircle02Icon, { size: 15, className: "tone-live" });
    }
    if (status === "failure") {
        return _jsx(AlertCircleIcon, { size: 15, className: "tone-danger" });
    }
    if (status === "running") {
        return _jsx(Loading03Icon, { size: 15, className: "spin tone-queue" });
    }
    if (status === "queued") {
        return _jsx(Clock01Icon, { size: 15, className: "tone-muted" });
    }
    return _jsx(MinusSignCircleIcon, { size: 15, className: "tone-muted" });
}
function nodeSubtitle(n, usual, upstreamFailed) {
    // A job that failed only because a job it waits on failed says so, instead of naming itself.
    const ownFailures = n.failed.flatMap((j) => {
        const name = j.name.replace(`${n.label} / `, "").replace(`${n.label} `, "");
        return name !== n.label ? [name] : [];
    });
    const failedNames = ownFailures.length ? ownFailures : upstreamFailed;
    return n.status === "pending"
        ? "not started"
        : n.failed.length
            ? ownFailures.length || !upstreamFailed.length
                ? failedNames.length
                    ? `failed: ${failedNames.join(", ")}`
                    : "failed here"
                : `failed because ${upstreamFailed.join(", ")} failed`
            : n.jobs.length > 1
                ? `${n.jobs.length} jobs`
                : hasNonZeroNumber(usual)
                    ? `usually ${formatDuration(usual)}`
                    : "";
}
function nodePresentation(n, now, upstreamFailed) {
    const took = nodeDuration(n, now);
    const usual = n.usual !== null ? n.usual * 1000 : null;
    const scaleMax = Math.max(took ?? 0, usual ?? 0, 1);
    const slow = took !== null && usual !== null && took > usual * 1.25 && usual > 30_000;
    const sub = nodeSubtitle(n, usual, upstreamFailed);
    return { took, usual, scaleMax, slow, sub };
}
function NodeBody({ n, info }) {
    const { took, usual, scaleMax, slow, sub } = info;
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "node-top", children: [_jsx(NodeIcon, { status: n.status }), _jsx(Truncate, { text: n.label, className: "node-name" }), took !== null && (_jsx("span", { className: `node-time num${slow ? " tone-attention" : ""}`, children: formatDuration(took) }))] }), _jsxs("div", { className: "node-sub", children: [_jsx(Truncate, { text: sub, className: n.failed.length ? "tone-danger" : "" }), took !== null && slow && hasNonZeroNumber(usual) && (_jsxs("span", { className: "num tone-attention", children: [(took / usual).toFixed(1), "\u00D7"] }))] }), took !== null && (_jsxs("span", { className: "node-bar", children: [_jsx("span", { className: "node-fill", style: { width: `${(took / scaleMax) * 100}%` } }), hasNonZeroNumber(usual) && (_jsx("span", { className: "node-usual", style: { left: `${(usual / scaleMax) * 100}%` } }))] }))] }));
}
export const RunNode = memo(function Node({ n, now, x, y, upstreamFailed, dim, onFocus, }) {
    const openUrl = useOpenUrl();
    const info = nodePresentation(n, now, upstreamFailed);
    return (_jsx(Hint, { content: _jsx(NodeTip, { node: n, upstreamFailed: upstreamFailed, now: now }), className: `node s-${n.status}${n.critical ? " critical" : ""}${dim ? " dim" : ""}${n.jobs.length ? "" : " inert"}`, style: { left: x, top: y, width: NODE_W, height: NODE_H }, "aria-label": n.label, onPointerEnter: () => {
            onFocus(n.id);
        }, onPointerLeave: () => {
            onFocus(null);
        }, onClick: () => {
            const job = n.failed[0] ?? n.jobs[0];
            if (hasText(job?.url)) {
                openUrl(job.url);
            }
        }, children: _jsx(NodeBody, { n: n, info: info }) }));
});
//# sourceMappingURL=RunNode.js.map