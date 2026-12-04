import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { DetailContext } from "./DetailContext.js";
import { DeploymentReports, ProductionTarget, WorkflowOutcomes } from "./DetailEvidence.js";
import { DetailHeader } from "./DetailHeader.js";
import { DetailPath } from "./DetailPath.js";
import { AgentCard, LocalCard } from "./PanelCards.js";
function LocalEvidence({ row, now }) {
    const { pr, sessions } = row;
    if (sessions.length === 0 && !pr.local && pr.evidenceCoverage?.agents !== "partial") {
        return null;
    }
    return (_jsxs("section", { children: [sessions.map((s) => (_jsx(AgentCard, { session: s, branch: pr.branch, now: now, showObservedTokens: pr.evidenceCoverage !== undefined }, s.id))), pr.local && _jsx(LocalCard, { local: pr.local, now: now }), pr.evidenceCoverage?.agents === "partial" && (_jsx("p", { className: "path-sub muted", children: "Local agent evidence is partial; some registered worktrees or recent sessions could not be read" }))] }));
}
export function DetailPanel({ row, snap, now, onClose, onOpenRun }) {
    return (_jsxs("aside", { className: "panel", "aria-label": `PR ${row.pr.number}`, children: [_jsx(DetailHeader, { row: row, onClose: onClose }), _jsx(LocalEvidence, { row: row, now: now }), _jsx(DetailPath, { row: row, snap: snap, now: now, onOpenRun: onOpenRun }), _jsx(WorkflowOutcomes, { pr: row.pr }), _jsx(ProductionTarget, { pr: row.pr, snap: snap }), _jsx(DeploymentReports, { pr: row.pr }), _jsx(DetailContext, { row: row })] }));
}
//# sourceMappingURL=DetailPanel.js.map