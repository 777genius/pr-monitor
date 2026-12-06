import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { hasText } from "../lib/values.js";
import { Hint } from "./Text.js";
import { Tip } from "./Tips.js";
import { BUCKET_FILL, BUCKET_LABEL, BUCKET_SHORT } from "../lib/time-split.js";
import { formatClock, formatDuration } from "../lib/time.js";
const pct = (share) => `${Math.round(share * 100)}%`;
/** Where the last day's PR time went, as one thin bar and its biggest share. */
export function TimeSplitChip({ split }) {
    const top = split.parts[0];
    if (!top) {
        return null;
    }
    return (_jsxs(Hint, { className: "tb-block tb-split", content: _jsx(Tip, { title: "Where PR time went, last 24 hours", state: `${formatDuration(split.totalMs)} of PR time`, list: split.parts.map((p) => (_jsxs("div", { className: "split-row", children: [_jsx("span", { className: "split-swatch", style: { background: BUCKET_FILL[p.bucket] } }), _jsx("span", { className: "split-name", children: BUCKET_LABEL[p.bucket] }), _jsx("span", { className: "num split-val", children: formatDuration(p.ms) }), _jsx("span", { className: "num split-pct", children: pct(p.share) })] }, p.bucket))), hint: "Summed over every PR, so PRs in parallel add up." }), children: [_jsx("span", { className: "split-bar", "aria-hidden": true, children: split.parts.map((p) => (_jsx("span", { style: { flexGrow: p.share, background: BUCKET_FILL[p.bucket] } }, p.bucket))) }), _jsxs("span", { className: "tb-sub", children: [_jsx("span", { className: "num tb-strong", children: pct(top.share) }), " ", BUCKET_SHORT[top.bucket]] })] }));
}
const bias = (s) => {
    const b = Math.round(s.biasSec / 60);
    if (b === 0) {
        return "on time, on balance";
    }
    return b > 0
        ? `lands ${formatDuration(s.biasSec * 1000)} later than shown, on balance`
        : `lands ${formatDuration(-s.biasSec * 1000)} earlier than shown, on balance`;
};
function ScoreBlock({ title, score }) {
    const facts = [
        ["Typical miss", formatDuration(score.medianAbsSec * 1000)],
        ["9 in 10", `within ${formatDuration(score.p90AbsSec * 1000)}`],
        ["Lean", bias(score)],
        ["Scored", `${score.estimates} estimates on ${score.prs} PR${score.prs === 1 ? "" : "s"}`],
    ];
    return (_jsxs("div", { className: "acc-block", children: [_jsx("div", { className: "tip-section-title", children: title }), _jsx("dl", { className: "tip-facts", children: facts.map(([k, v]) => (_jsxs("div", { children: [_jsx("dt", { children: k }), _jsx("dd", { className: "num", children: v })] }, k))) })] }));
}
/** How close the board's own estimates came over the last day, scored against what actually happened. */
export function AccuracyChip({ accuracy }) {
    const head = accuracy.live ?? accuracy.checks;
    return (_jsx(Hint, { className: "tb-accuracy", content: _jsx(Tip, { title: "How good the estimates were, last 24 hours", list: [
                accuracy.live && _jsx(ScoreBlock, { title: "Live in", score: accuracy.live }, "live"),
                accuracy.checks && (_jsx(ScoreBlock, { title: "Checks done in", score: accuracy.checks }, "checks")),
            ].filter(Boolean), hint: head
                ? "Every two minutes the board writes down what it shows, then checks it against the deploy or the green finish. Ejections and red runs are not counted."
                : "No scored estimates are available for this board." }), children: _jsx("span", { className: "tb-sub num", children: head ? `±${formatDuration(head.medianAbsSec * 1000)}` : "unscored" }) }));
}
/** "as of 04:13" while every source is current; otherwise what is behind, in the warning colour. */
export function FreshnessStamp({ fresh, now }) {
    const problem = fresh.problems[0];
    return (_jsx(Hint, { className: `tb-stamp num${hasText(problem) ? " tb-behind" : ""}`, content: _jsx("div", { className: "freshness-tip", children: _jsx(Tip, { title: hasText(problem) ? "Some data is behind" : "Everything is current", list: fresh.problems.map((p) => (_jsx("div", { children: p }, p))), facts: fresh.sources }) }), children: problem ?? `as of ${formatClock(now)}` }));
}
const LIST_MAX = 10;
/** A short list of PRs for a top-bar hover: number, title, and why it is listed. */
export function PrList({ prs }) {
    const rows = prs.slice(0, LIST_MAX).map((p) => (_jsxs("div", { className: "tip-pr", children: [_jsxs("span", { className: "num tip-dim", children: ["#", p.pr] }), _jsx("span", { className: "truncate", children: p.title }), _jsx("span", { className: "tip-dim num", children: p.why })] }, p.pr)));
    return (_jsxs(_Fragment, { children: [rows, prs.length > LIST_MAX && _jsxs("div", { className: "tip-more", children: [prs.length - LIST_MAX, " more"] })] }));
}
//# sourceMappingURL=TopBarStats.js.map