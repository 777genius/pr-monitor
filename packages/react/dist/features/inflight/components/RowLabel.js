import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { hasText } from "../lib/values.js";
import { AlertCircleIcon, Comment01Icon, Layers01Icon, } from "@theexperiencecompany/gaia-icons/solid-rounded";
import { runningSpan } from "../lib/derive.js";
import { useSnapshot } from "../lib/context.js";
import { agentAbsence, prStateLabel } from "../lib/explain.js";
import { stackColor } from "../lib/stage.js";
import { ms } from "../lib/time.js";
import { agentOnBranch } from "../lib/tools.js";
import { PrStateIcon, StatusIcon, ToolIcon } from "./icons.js";
import { AgentFixingTip, AgentTip, EjectedTip, NoAgentTip, StackTip, StatusTip, ThreadsTip, } from "./RowTips.js";
import { Hint, Linked, PrLink, Truncate } from "./Text.js";
import { runProgressSections } from "./run-progress.js";
import { TextTip, Tip } from "./Tips.js";
/** The run bar's hover: the same done, running and next lists as every other progress tooltip. */
function RunTip({ p, span }) {
    const snap = useSnapshot();
    return (_jsx(Tip, { wide: true, title: "Run progress", state: `${p.done} of ${p.total} done`, lead: `This run's job groups: ${p.done} done, ${p.running} running, ${p.left} not started yet${p.failed ? `, ${p.failed} failed` : ""}. The bar fills as they finish.`, sections: runProgressSections(span, snap, ms(snap.generatedAt)) }));
}
/** What the bar's text says, in the same counts the tooltip lists: failed, running, and not started yet. */
function runSummary(p) {
    if (p.failed) {
        return `${p.failed} failed`;
    }
    const parts = [p.running && `${p.running} running`, p.left && `${p.left} next`].filter(Boolean);
    // Every group finished but the run is not closed yet: "done" would claim more than GitHub does.
    return parts.length ? parts.join(", ") : "finishing";
}
/** One bar for the whole run, and where its job groups stand; the breakdown by kind of work is on hover. */
function RunBar({ p, span }) {
    return (_jsxs(Hint, { content: _jsx(RunTip, { p: p, span: span }), className: "runbar", children: [_jsxs("span", { className: "runbar-track", children: [_jsx("span", { className: "runbar-fill", style: { width: `${(p.done / p.total) * 100}%` } }), p.failed > 0 && (_jsx("span", { className: "runbar-failed", style: { width: `${(p.failed / p.total) * 100}%` } }))] }), _jsx("span", { className: `runbar-text num${p.failed ? " tone-danger" : ""}`, children: runSummary(p) })] }));
}
/** The second line of the right column says the thing that matters for this stage, and nothing the section already says. */
function StageDetail({ row, showState }) {
    const { status, progress } = row;
    const live = status.kind === "checks" ||
        status.kind === "building" ||
        (status.kind === "queued" && progress && progress.left + progress.running > 0);
    const run = runningSpan(row.pr);
    if (live === true && progress && run) {
        return _jsx(RunBar, { p: progress, span: run });
    }
    // The failing job is already the right column's headline; the second line says who is on it.
    if (status.kind === "failed" || status.kind === "ejected") {
        return status.tone === "danger" ? (_jsx(Hint, { content: _jsx(NoAgentTip, { row: row }), className: "detail-line num", children: agentAbsence(row.lead, row.pr).short })) : (_jsx(Hint, { content: _jsx(AgentFixingTip, {}), className: "detail-line num", children: "agent fixing" }));
    }
    if ((status.kind === "queued" || showState) && hasText(status.fact)) {
        return (_jsx(Hint, { content: _jsx(StatusTip, { row: row }), className: "detail-line num truncate", children: _jsx(Linked, { text: status.fact }) }));
    }
    return null;
}
/** The row's piece of its stack's bracket: the curve out of the top PR, the run past a middle one, the curve into the last. */
function StackLine({ above, below }) {
    const piece = above && below ? "stack-through" : below ? "stack-start" : "stack-end";
    return _jsx("span", { className: `stack-line ${piece}`, "aria-hidden": "true" });
}
function HistoryLabel({ row, style, stackLine, }) {
    const { pr, status } = row;
    return (_jsxs("div", { className: "row-label history", style: style, children: [stackLine, _jsx(Hint, { content: _jsx(TextTip, { text: prStateLabel(pr) }), className: "pr-icon-hint", children: _jsx(PrStateIcon, { pr: pr, size: 15 }) }), _jsx(Hint, { content: _jsx(StatusTip, { row: row, withTitle: true }), className: "title truncate", children: pr.title }), _jsx(PrLink, { n: pr.number, className: "pr-number" }), _jsx(Hint, { content: _jsx(StatusTip, { row: row }), className: `history-fact tone-${status.tone}`, children: status.fact ?? status.text })] }));
}
function AgentLabel({ row }) {
    const { pr, lead } = row;
    const snap = useSnapshot();
    const agentHere = lead !== undefined && agentOnBranch(row.sessions, pr.branch, pr.local);
    return lead ? (_jsxs(Hint, { content: _jsx(AgentTip, { session: lead, pr: pr, now: ms(snap.generatedAt) }), className: `agent${agentHere ? " live" : ""}`, children: [_jsx(ToolIcon, { tool: lead.tool, size: 16 }), _jsx("span", { className: `truncate${agentHere ? " shimmer" : ""}`, children: lead.title }), row.sessions.length > 1 && _jsxs("span", { className: "more num", children: ["+", row.sessions.length - 1] })] })) : (_jsx(Hint, { content: _jsx(NoAgentTip, { row: row }), className: "agent none", children: pr.evidenceCoverage && pr.evidenceCoverage.agents !== "complete"
            ? "agent evidence incomplete"
            : "no local agent" }));
}
function RowChips({ row }) {
    const { pr, stack } = row;
    const snap = useSnapshot();
    return (_jsxs(_Fragment, { children: [row.ejections > 0 && (_jsxs(Hint, { content: _jsx(EjectedTip, { pr: pr }), className: "chip danger", children: [_jsx(AlertCircleIcon, { size: 13 }), _jsxs("span", { className: "num", children: ["ejected ", row.ejections, "\u00D7"] })] })), stack && (_jsxs(Hint, { content: _jsx(StackTip, { row: row, prs: snap.prs }), className: "chip stack", children: [_jsx(Layers01Icon, { size: 13 }), _jsxs("span", { className: "num", children: ["Stack ", stack.index, " \u00B7 ", stack.depth + 1, "/", stack.size] })] })), pr.unresolvedThreads > 0 && (_jsxs(Hint, { content: _jsx(ThreadsTip, { n: pr.unresolvedThreads }), className: "chip", children: [_jsx(Comment01Icon, { size: 13 }), _jsx("span", { className: "num", children: pr.reviewThreadsComplete === false ? `≥${pr.unresolvedThreads}` : pr.unresolvedThreads })] }))] }));
}
function RowSide({ row, showState }) {
    const { status } = row;
    return (_jsxs("div", { className: "side", children: [showState ? (_jsxs(Hint, { content: _jsx(StatusTip, { row: row }), className: `state tone-${status.tone}`, children: [_jsx(StatusIcon, { kind: status.kind, size: 15 }), status.text] })) : (hasText(status.brief) && (_jsx(Hint, { content: _jsx(StatusTip, { row: row }), className: `state num truncate tone-${status.tone}`, children: status.brief }))), _jsx(StageDetail, { row: row, showState: showState })] }));
}
export function RowLabel({ row, history, showState, stackAbove, stackBelow }) {
    const { pr, stack } = row;
    const style = stack ? { "--stack": stackColor(stack.hue) } : undefined;
    const stackLine = stack && (stackAbove || stackBelow) ? (_jsx(StackLine, { above: stackAbove, below: stackBelow })) : null;
    if (history) {
        return _jsx(HistoryLabel, { row: row, style: style, stackLine: stackLine });
    }
    return (_jsxs("div", { className: "row-label", style: style, children: [stackLine, _jsx(Hint, { content: _jsx(TextTip, { text: prStateLabel(pr) }), className: "pr-icon-hint", children: _jsx(PrStateIcon, { pr: pr }) }), _jsxs("div", { className: "main", children: [_jsx(Truncate, { text: pr.title, className: "title" }), _jsxs("div", { className: "meta", children: [_jsx(PrLink, { n: pr.number, className: "pr-number" }), !showState && _jsx(AgentLabel, { row: row }), _jsx(RowChips, { row: row })] })] }), _jsx(RowSide, { row: row, showState: showState })] }));
}
//# sourceMappingURL=RowLabel.js.map