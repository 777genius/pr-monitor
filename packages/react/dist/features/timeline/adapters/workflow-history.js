import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { elapsedMs, formatDuration } from "@pr-monitor/core";
import { Badge, border, cellStyle, ExecutionBadge, GitHubLink, mutedStyle, Timestamp, } from "./presentation.js";
function JobRow({ job, now, historical, onOpenUrl, }) {
    const queueEnd = job.startedAt ??
        (["queued", "pending", "waiting", "requested"].includes(job.status) ? now : null);
    const executionEnd = job.completedAt ?? (job.status === "in_progress" ? now : null);
    return (_jsxs("tr", { children: [_jsx("td", { style: { ...cellStyle, overflowWrap: "anywhere" }, children: _jsx(GitHubLink, { url: job.url, onOpenUrl: onOpenUrl, children: job.name }) }), _jsx("td", { style: cellStyle, children: _jsx(ExecutionBadge, { status: job.status, conclusion: job.conclusion, historical: historical }) }), _jsx("td", { style: { ...cellStyle, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }, children: formatDuration(elapsedMs(job.createdAt, queueEnd)) }), _jsx("td", { style: { ...cellStyle, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }, children: formatDuration(elapsedMs(job.startedAt, executionEnd)) })] }));
}
function WorkflowJobs(props) {
    const { run } = props;
    if (run.jobs.length === 0) {
        return (_jsx("p", { style: { ...mutedStyle, margin: "0 12px 12px" }, children: "No job timings available for this attempt." }));
    }
    return (_jsx("div", { style: { overflowX: "auto" }, children: _jsxs("table", { style: { width: "100%", borderCollapse: "collapse", fontSize: 12 }, children: [_jsxs("caption", { style: { textAlign: "left", padding: "0 12px 8px", ...mutedStyle }, children: ["Jobs for attempt ", run.attempt, ". Queue wait and execution are measured separately."] }), _jsx("thead", { children: _jsx("tr", { children: ["Job", "Result", "Queue wait", "Execution"].map((heading) => (_jsx("th", { scope: "col", style: { ...cellStyle, fontWeight: 600, whiteSpace: "nowrap" }, children: heading }, heading))) }) }), _jsx("tbody", { children: run.jobs.map((job) => (_jsx(JobRow, { ...props, job: job }, job.id))) })] }) }));
}
function WorkflowAttempt(props) {
    const { run, snapshot, onOpenUrl } = props;
    const previousHead = run.headSha !== snapshot.pullRequest.headSha;
    const historical = props.historical || previousHead;
    return (_jsxs("section", { "aria-label": `Workflow run ${run.id} attempt ${run.attempt}`, style: { border, borderRadius: 7 }, children: [_jsxs("div", { style: { padding: "10px 12px", overflowWrap: "anywhere" }, children: [_jsx("strong", { children: run.name }), " ", _jsxs("span", { style: mutedStyle, children: ["Run ", run.id, " \u00B7 Attempt ", run.attempt] }), " ", _jsx(ExecutionBadge, { status: run.status, conclusion: run.conclusion, historical: historical })] }), _jsxs("div", { style: {
                    padding: "0 12px 10px",
                    display: "flex",
                    gap: "4px 12px",
                    flexWrap: "wrap",
                    ...mutedStyle,
                }, children: [_jsxs("code", { "aria-label": `Head commit ${run.headSha}`, children: ["Head ", run.headSha.slice(0, 12)] }), previousHead ? _jsx(Badge, { children: "Previous head" }) : null, _jsxs("span", { children: ["Started ", _jsx(Timestamp, { value: run.startedAt })] }), _jsx(GitHubLink, { url: run.url, onOpenUrl: onOpenUrl, children: "View run on GitHub" })] }), _jsx(WorkflowJobs, { ...props, historical: historical, now: previousHead ? snapshot.fetchedAt : props.now })] }));
}
export function WorkflowHistory(props) {
    const { snapshot } = props;
    const runs = snapshot.runs.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id || b.attempt - a.attempt);
    return (_jsxs("section", { "aria-label": "Workflow attempts", style: { marginTop: 20 }, children: [_jsx("h3", { style: { margin: "0 0 8px", fontSize: 13 }, children: "Workflow attempts" }), runs.length === 0 ? (_jsx("p", { style: mutedStyle, children: snapshot.coverage.workflows === "complete"
                    ? "No workflow runs reported for this head."
                    : "Workflow run data is unavailable or incomplete." })) : null, _jsx("div", { style: { display: "grid", gap: 8 }, children: runs.map((run) => (_jsx(WorkflowAttempt, { ...props, run: run }, `${run.id}:${run.attempt}`))) })] }));
}
//# sourceMappingURL=workflow-history.js.map