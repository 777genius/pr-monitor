import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useOpenUrl } from "../lib/context.js";
import { formatClock, ms } from "../lib/time.js";
import { hasNonZeroNumber, hasText } from "../lib/values.js";
import { BuiltImages } from "./ImageList.js";
export function WorkflowOutcomes({ pr }) {
    const openUrl = useOpenUrl();
    if (!hasNonZeroNumber(pr.workflowReports?.length)) {
        return null;
    }
    return (_jsxs("section", { children: [_jsx("h3", { children: "Current workflow outcomes" }), _jsx("dl", { className: "facts", children: pr.workflowReports.map((run) => (_jsxs("div", { className: "fact-row", children: [_jsx("dt", { children: run.label }), _jsx("dd", { children: _jsx("a", { href: run.url, target: "_blank", rel: "noreferrer", onClick: (event) => {
                                    event.preventDefault();
                                    openUrl(run.url);
                                }, children: run.status === "completed" ? (run.conclusion ?? "unknown") : run.status }) })] }, run.key))) })] }));
}
export function ProductionTarget({ pr, snap }) {
    const evidence = pr.productionEvidence;
    if (!evidence) {
        return null;
    }
    return (_jsxs("section", { children: [_jsx("h3", { children: "Selected production target" }), _jsxs("p", { children: [evidence.environment, " \u00B7 ", evidence.state.replaceAll("-", " ")] }), hasText(evidence.commit) && (_jsxs("p", { className: "num", children: ["Observed commit: ", evidence.commit.slice(0, 12)] })), hasText(evidence.buildKey) &&
                hasNonZeroNumber(snap.registry.builds[evidence.buildKey]?.length) && (_jsx(BuiltImages, { builds: snap.registry.builds[evidence.buildKey] ?? [], registry: snap.registry }))] }));
}
export function DeploymentReports({ pr }) {
    if (!hasNonZeroNumber(pr.deploymentReports?.length)) {
        return null;
    }
    return (_jsxs("section", { children: [_jsx("h3", { children: "Reported GitHub deployments" }), _jsx("p", { children: "These statuses do not establish what is currently live." }), _jsx("dl", { className: "facts", children: pr.deploymentReports.map((report) => (_jsxs("div", { className: "fact-row", children: [_jsx("dt", { children: report.environment }), _jsxs("dd", { children: [report.state, hasText(report.at) && _jsxs("span", { className: "num", children: [" \u00B7 ", formatClock(ms(report.at))] })] })] }, report.id))) })] }));
}
//# sourceMappingURL=DetailEvidence.js.map