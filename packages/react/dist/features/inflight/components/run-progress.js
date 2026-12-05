import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { hasNonZeroNumber, hasText } from "../lib/values.js";
import { buildFlow } from "../lib/flow.js";
import { formatDuration } from "../lib/time.js";
const PROGRESS_SHOWN = 6;
const DONE_SHOWN = 3;
const usual = (n) => n.usual !== null ? `usually ${formatDuration(n.usual * 1000)}` : "";
/** One job group in a progress list: its name, and its time against its usual where that means something. */
function progressLine(node, right, tone) {
    return (_jsxs("div", { className: "tip-job", children: [_jsx("span", { className: `tip-job-name${hasText(tone) ? ` ${tone}` : ""}`, children: node.label }), _jsx("span", { className: "num tip-job-time tip-dim", children: right })] }, node.id));
}
const capped = (lines, total) => total > lines.length
    ? [
        ...lines,
        _jsxs("div", { className: "tip-more", children: [total - lines.length, " more"] }, "more"),
    ]
    : lines;
function progressGroups(nodes, now) {
    const by = (statuses) => {
        const wanted = new Set(statuses);
        return nodes.filter((node) => wanted.has(node.status));
    };
    return {
        running: by(["running", "queued"]).toSorted((a, b) => (a.start ?? now) - (b.start ?? now)),
        next: by(["pending"]).toSorted((a, b) => a.layer - b.layer),
        failed: by(["failure"]),
        done: by(["success", "cancelled"]).toSorted((a, b) => (b.end ?? 0) - (b.start ?? 0) - ((a.end ?? 0) - (a.start ?? 0))),
    };
}
/**
 * Where a run stands, group by group, the same in every tooltip that shows progress: what is running against its
 * usual time, what comes next, what failed, and the slowest of what is done.
 */
export function runProgressSections(span, snap, now) {
    const flow = buildFlow(span, snap.workflow, snap.jobDurations, now);
    const { running, next, failed, done } = progressGroups(flow.nodes, now);
    const sections = [];
    if (failed.length) {
        sections.push({
            title: `Failed (${failed.length})`,
            body: failed.map((n) => progressLine(n, "failed", "tone-danger")),
        });
    }
    if (running.length) {
        sections.push({
            title: `Running (${running.length})`,
            body: capped(running.slice(0, PROGRESS_SHOWN).map((n) => {
                const took = now - (n.start ?? now);
                const slow = n.usual !== null && took > n.usual * 1000;
                return progressLine(n, `${formatDuration(took)}${n.usual !== null ? `, ${usual(n)}` : ""}`, slow ? "tone-attention" : undefined);
            }), running.length),
        });
    }
    if (next.length) {
        sections.push({
            title: `Next (${next.length})`,
            body: capped(next.slice(0, PROGRESS_SHOWN).map((n) => progressLine(n, usual(n))), next.length),
        });
    }
    if (done.length) {
        sections.push({
            title: `Done (${done.length})`,
            body: capped(done
                .slice(0, DONE_SHOWN)
                .map((n) => progressLine(n, hasNonZeroNumber(n.end) && hasNonZeroNumber(n.start)
                ? formatDuration(n.end - n.start)
                : "done")), done.length),
        });
    }
    return sections;
}
//# sourceMappingURL=run-progress.js.map