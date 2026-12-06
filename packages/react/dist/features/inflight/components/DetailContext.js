import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Layers01Icon } from "@theexperiencecompany/gaia-icons/solid-rounded";
import { formatClock, formatDuration, ms } from "../lib/time.js";
import { PrLink } from "./Text.js";
function StackFacts({ row }) {
    const { pr, stack } = row;
    if (!stack) {
        return null;
    }
    return (_jsxs("div", { className: "fact-row", children: [_jsx("dt", { children: "Stack" }), _jsxs("dd", { children: [_jsx(Layers01Icon, { size: 14 }), " ", stack.depth + 1, " of ", stack.size, pr.stackParent !== null && (_jsxs(_Fragment, { children: [", on ", _jsx(PrLink, { n: pr.stackParent })] })), pr.stackChildren.map((c) => (_jsxs("span", { children: [", under ", _jsx(PrLink, { n: c })] }, c)))] })] }));
}
function ShippedFacts({ pr }) {
    if (!pr.shippedBy || pr.shippedBy.withPrs.length === 0) {
        return null;
    }
    return (_jsxs("div", { className: "fact-row", children: [_jsx("dt", { children: "Deployed with" }), _jsx("dd", { children: pr.shippedBy.withPrs.map((n, i) => (_jsxs("span", { children: [i > 0 && ", ", _jsx(PrLink, { n: n })] }, n))) })] }));
}
function LocalFacts({ local }) {
    if (local.length === 0) {
        return null;
    }
    const commits = local.filter((m) => m.kind === "commit").length;
    const hookTime = local
        .filter((m) => m.kind === "commit")
        .reduce((a, m) => a + (m.durationMs ?? 0), 0);
    return (_jsxs("div", { className: "fact-row", children: [_jsx("dt", { children: "Local" }), _jsxs("dd", { children: [commits, " ", commits === 1 ? "commit" : "commits", ", ", formatDuration(hookTime), " in hooks", _jsx("ul", { className: "local-list", children: local.map((m) => (_jsxs("li", { className: m.ok ? "" : "tone-danger", children: [_jsx("span", { children: m.label }), _jsxs("span", { className: "num", children: [formatClock(ms(m.at)), " \u00B7 ", formatDuration(m.durationMs ?? 0)] })] }, `${m.kind}-${m.at}`))) })] })] }));
}
export function DetailContext({ row }) {
    const { pr, stack } = row;
    const local = pr.markers.filter((m) => m.kind === "commit" || m.kind === "gate");
    if (!stack && !(pr.shippedBy && pr.shippedBy.withPrs.length > 0) && local.length === 0) {
        return null;
    }
    return (_jsxs("section", { children: [_jsx("h3", { children: "Context" }), _jsxs("dl", { className: "facts", children: [_jsx(StackFacts, { row: row }), _jsx(ShippedFacts, { pr: pr }), _jsx(LocalFacts, { local: local })] })] }));
}
//# sourceMappingURL=DetailContext.js.map