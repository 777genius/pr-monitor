import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { formatDuration, } from "@pr-monitor/core";
import { Badge, border, FailureNotice, GitHubLink, mutedStyle, readableStatus, Timestamp, } from "./presentation.js";
const ciLabels = {
    unknown: "Not fully known",
    queued: "Queued",
    running: "Running",
    failed: "Failed",
    attention: "Needs attention",
    passed: "Passed",
};
const reviewLabels = {
    unknown: "Not fully known",
    pending: "Awaiting approval on this head",
    changes_requested: "Changes requested",
    approved: "Approval on this head",
};
const mergeLabels = {
    merged: "Merged",
    closed: "Closed",
    draft: "Draft",
    conflicts: "Conflicts reported",
    blocked: "Blocked",
    unknown: "Eligibility not established",
};
export function SnapshotHeader({ snapshot, view, historical, refreshing, onOpenUrl, }) {
    const pr = snapshot.pullRequest;
    return (_jsxs("header", { children: [_jsxs("div", { style: { ...mutedStyle, marginBottom: 4 }, children: [pr.repository.owner, "/", pr.repository.repo, " \u00B7 #", pr.number] }), _jsx("h2", { style: { margin: "0 0 8px", fontSize: 18, lineHeight: 1.35, overflowWrap: "anywhere" }, children: _jsx(GitHubLink, { url: pr.url, onOpenUrl: onOpenUrl, children: pr.title }) }), _jsxs("div", { style: { display: "flex", gap: "4px 12px", flexWrap: "wrap", ...mutedStyle }, children: [_jsx("span", { children: pr.author }), _jsxs("span", { children: ["PR age ", formatDuration(view.ageMs)] }), _jsxs("code", { "aria-label": `Head commit ${pr.headSha}`, children: ["Head ", pr.headSha.slice(0, 12)] }), _jsxs("span", { style: { overflowWrap: "anywhere" }, children: [pr.headBranch, " \u2192 ", pr.baseBranch] })] }), _jsxs("div", { style: { ...mutedStyle, marginTop: 8 }, children: [historical ? "Last successful snapshot: " : "Updated: ", _jsx(Timestamp, { value: snapshot.fetchedAt }), refreshing ? _jsx("span", { role: "status", children: " \u00B7 Refreshing\u2026" }) : null] })] }));
}
export function SnapshotNotices({ snapshot, historical, error, }) {
    return (_jsxs(_Fragment, { children: [error ? _jsx(FailureNotice, { error: error }) : null, historical ? (_jsx("p", { role: "status", style: { padding: "9px 12px", border, borderRadius: 6 }, children: "Showing a saved snapshot. Status and execution timing may be out of date." })) : null, snapshot.issues.length > 0 ? (_jsxs("aside", { "aria-label": "Incomplete data", style: { border, borderRadius: 6, padding: "8px 12px", marginTop: 10 }, children: [_jsx("strong", { style: { fontSize: 12 }, children: "Some observations are incomplete" }), _jsx("ul", { style: { margin: "4px 0 0", paddingLeft: 18, ...mutedStyle }, children: snapshot.issues.map((issue, index) => (_jsxs("li", { children: [readableStatus(issue.section), ": ", issue.message, issue.retryAt !== null ? (_jsxs(_Fragment, { children: [" ", "Retry after ", _jsx(Timestamp, { value: issue.retryAt }), "."] })) : null] }, `${issue.section}:${issue.code}:${index}`))) })] })) : null] }));
}
export function ObservationLanes({ view, historical, }) {
    const ciTone = historical
        ? "neutral"
        : view.ci === "passed"
            ? "positive"
            : view.ci === "failed"
                ? "negative"
                : view.ci === "attention"
                    ? "warning"
                    : "neutral";
    return (_jsxs(_Fragment, { children: [_jsxs("div", { style: {
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
                    gap: 8,
                    marginTop: 14,
                }, children: [_jsxs("section", { "aria-label": "CI lane", style: { border, borderRadius: 7, padding: "10px 12px" }, children: [_jsx("h3", { style: { ...mutedStyle, margin: "0 0 7px" }, children: "CI" }), _jsx(Badge, { tone: ciTone, children: ciLabels[view.ci] })] }), _jsxs("section", { "aria-label": "Review lane", style: { border, borderRadius: 7, padding: "10px 12px" }, children: [_jsx("h3", { style: { ...mutedStyle, margin: "0 0 7px" }, children: "Reviews" }), _jsx(Badge, { tone: !historical && view.review === "changes_requested" ? "warning" : "neutral", children: reviewLabels[view.review] })] }), _jsxs("section", { "aria-label": "Merge lane", style: { border, borderRadius: 7, padding: "10px 12px" }, children: [_jsx("h3", { style: { ...mutedStyle, margin: "0 0 7px" }, children: "Merge" }), _jsx(Badge, { children: mergeLabels[view.merge] })] })] }), _jsx("p", { style: { ...mutedStyle, margin: "8px 0 0" }, children: "Checks, reviews and merge eligibility are separate observations. Repository rules and the merge queue may add requirements." })] }));
}
//# sourceMappingURL=timeline-summary.js.map