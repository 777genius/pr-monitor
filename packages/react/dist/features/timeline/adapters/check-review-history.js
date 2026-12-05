import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { elapsedMs, formatDuration } from "@pr-monitor/core";
import { Badge, border, cellStyle, ExecutionBadge, GitHubLink, mutedStyle, readableStatus, Timestamp, } from "./presentation.js";
function CheckRow({ check, snapshot, now, historical, onOpenUrl, }) {
    const previousHead = check.headSha !== snapshot.pullRequest.headSha;
    const observedAt = previousHead ? snapshot.fetchedAt : now;
    const end = check.completedAt ?? (check.status === "in_progress" ? observedAt : null);
    return (_jsxs("tr", { children: [_jsxs("td", { style: cellStyle, children: [_jsx(GitHubLink, { url: check.url, onOpenUrl: onOpenUrl, children: check.name }), previousHead ? (_jsxs(_Fragment, { children: [" ", _jsx(Badge, { children: "Previous head" })] })) : null, _jsx("div", { style: mutedStyle, children: check.context })] }), _jsx("td", { style: cellStyle, children: _jsx(ExecutionBadge, { status: check.status, conclusion: check.conclusion, historical: historical || previousHead }) }), _jsx("td", { style: { ...cellStyle, whiteSpace: "nowrap" }, children: formatDuration(elapsedMs(check.startedAt, end)) })] }));
}
export function CheckHistory(props) {
    const { snapshot } = props;
    return (_jsxs("section", { "aria-label": "Checks", style: { marginTop: 20 }, children: [_jsx("h3", { style: { fontSize: 13, margin: "0 0 8px" }, children: "Checks and commit statuses" }), snapshot.checks.length === 0 ? (_jsx("p", { style: mutedStyle, children: snapshot.coverage.checks === "complete"
                    ? "No checks reported for this head."
                    : "Check data is unavailable or incomplete." })) : (_jsx("div", { style: { overflowX: "auto", border, borderRadius: 7 }, children: _jsxs("table", { style: { width: "100%", borderCollapse: "collapse", fontSize: 12 }, children: [_jsx("thead", { children: _jsx("tr", { children: ["Check", "Result", "Execution"].map((label) => (_jsx("th", { scope: "col", style: { ...cellStyle, fontWeight: 600 }, children: label }, label))) }) }), _jsx("tbody", { children: snapshot.checks.map((check) => (_jsx(CheckRow, { ...props, check: check }, check.id))) })] }) }))] }));
}
function ReviewRow({ review, snapshot, onOpenUrl, }) {
    return (_jsxs("li", { style: { borderLeft: border, padding: "4px 0 4px 12px" }, children: [_jsx(GitHubLink, { url: review.url, onOpenUrl: onOpenUrl, children: review.author }), " ", _jsx(Badge, { children: readableStatus(review.state) }), review.commitSha !== snapshot.pullRequest.headSha ? (_jsxs(_Fragment, { children: [" ", _jsx(Badge, { children: review.commitSha === null ? "Head unknown" : "Previous head" })] })) : null, _jsx("div", { style: mutedStyle, children: _jsx(Timestamp, { value: review.submittedAt }) })] }));
}
export function ReviewHistory(props) {
    const { snapshot } = props;
    const reviews = snapshot.reviews.toSorted((a, b) => (b.submittedAt ?? "").localeCompare(a.submittedAt ?? "") || b.id - a.id);
    return (_jsxs("section", { "aria-label": "Review history", style: { marginTop: 20 }, children: [_jsx("h3", { style: { fontSize: 13, margin: "0 0 8px" }, children: "Review history" }), reviews.length === 0 ? (_jsx("p", { style: mutedStyle, children: snapshot.coverage.reviews === "complete"
                    ? "No submitted reviews."
                    : "Review data is unavailable or incomplete." })) : (_jsx("ol", { style: { listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }, children: reviews.map((review) => (_jsx(ReviewRow, { ...props, review: review }, review.id))) }))] }));
}
//# sourceMappingURL=check-review-history.js.map