import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Badge, border, FailureNotice, mutedStyle, panelStyle, Timestamp } from "./presentation.js";
const rowStyle = {
    width: "100%",
    textAlign: "left",
    border,
    borderRadius: 7,
    padding: "11px 12px",
    color: "inherit",
    font: "inherit",
    cursor: "pointer",
};
const moreStyle = {
    border,
    borderRadius: 6,
    background: "transparent",
    color: "inherit",
    padding: "7px 12px",
    marginTop: 10,
};
function PullRequestRow({ pr, selected, onSelect, }) {
    const background = selected
        ? "var(--pr-monitor-selected, rgba(104, 126, 210, 0.12))"
        : "transparent";
    const state = pr.state === "merged"
        ? "Merged"
        : pr.state === "closed"
            ? "Closed"
            : pr.draft
                ? "Draft"
                : "Open";
    return (_jsx("li", { children: _jsxs("button", { type: "button", "aria-current": selected ? "true" : undefined, "aria-label": `Open pull request #${pr.number}: ${pr.title} (${state})`, onClick: () => {
                onSelect(pr);
            }, style: { ...rowStyle, background }, children: [_jsxs("span", { style: { display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }, children: [_jsxs("span", { style: { ...mutedStyle, fontFamily: "monospace" }, children: ["#", pr.number] }), _jsx("strong", { style: { fontSize: 13, fontWeight: 600, overflowWrap: "anywhere", flex: 1 }, children: pr.title }), state !== "Open" ? _jsx(Badge, { children: state }) : null] }), _jsxs("span", { style: { ...mutedStyle, display: "block", marginTop: 5, overflowWrap: "anywhere" }, children: [pr.author, " \u00B7 ", pr.headBranch, " \u2192 ", pr.baseBranch] }), _jsxs("span", { style: { ...mutedStyle, display: "block", marginTop: 2 }, children: ["Updated ", _jsx(Timestamp, { value: pr.updatedAt })] })] }) }));
}
/** A controlled list for one repository. The host owns fetching, selection and authorization. */
export function PullRequestList({ items, selectedNumber, onSelect, loading = false, error, onLoadMore, }) {
    return (_jsxs("section", { "aria-label": "Pull requests", "aria-busy": loading, style: panelStyle, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }, children: [_jsx("h2", { style: { margin: 0, fontSize: 14, fontWeight: 600 }, children: "Pull requests" }), _jsxs("span", { style: mutedStyle, children: [items.length, " loaded"] }), loading ? (_jsx("span", { role: "status", style: { ...mutedStyle, marginLeft: "auto" }, children: "Loading\u2026" })) : null] }), error ? _jsx(FailureNotice, { error: error }) : null, items.length === 0 && !loading ? (_jsx("p", { style: { ...mutedStyle, padding: "12px 0" }, children: error
                    ? "Pull requests could not be loaded."
                    : "No open pull requests in this repository." })) : null, _jsx("ul", { style: { listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 6 }, children: items.map((pr) => (_jsx(PullRequestRow, { pr: pr, selected: pr.number === selectedNumber, onSelect: onSelect }, `${pr.repository.owner}/${pr.repository.repo}#${pr.number}`))) }), onLoadMore ? (_jsx("button", { type: "button", disabled: loading, onClick: onLoadMore, style: { ...moreStyle, cursor: loading ? "default" : "pointer" }, children: "Load more pull requests" })) : null] }));
}
//# sourceMappingURL=pull-request-list.js.map