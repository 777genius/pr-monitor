import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Button } from "@heroui/react";
import { ArrowUpRight01Icon, Cancel01Icon, Github01Icon, } from "@theexperiencecompany/gaia-icons/solid-rounded";
import { useOpenUrl } from "../lib/context.js";
import { hasText } from "../lib/values.js";
import { PrStateIcon, StatusIcon } from "./icons.js";
import { PrLink, Truncate } from "./Text.js";
function StatusCallout({ status }) {
    return (_jsxs("div", { className: `callout tone-${status.tone}`, children: [_jsx(StatusIcon, { kind: status.kind }), _jsxs("span", { className: "callout-text", children: [_jsx("span", { className: "callout-main", children: status.fact?.toLowerCase().startsWith(status.text.toLowerCase()) === true ? (status.fact.charAt(0).toUpperCase() + status.fact.slice(1)) : (_jsxs(_Fragment, { children: [status.text, hasText(status.fact) && _jsxs("span", { className: "callout-fact", children: [" \u00B7 ", status.fact] })] })) }), hasText(status.next) && status.fact?.includes(status.next) !== true && (_jsxs("span", { className: "callout-next", children: ["Next: ", status.next] }))] })] }));
}
function DetailLinks({ pr }) {
    const openUrl = useOpenUrl();
    return (_jsxs("div", { className: "panel-links", children: [_jsxs("a", { href: pr.url, target: "_blank", rel: "noreferrer", onClick: (event) => {
                    event.preventDefault();
                    openUrl(pr.url);
                }, children: [_jsx(Github01Icon, { size: 15 }), " GitHub ", _jsx(ArrowUpRight01Icon, { size: 12 })] }), _jsxs("span", { className: "diffstat num", children: [_jsxs("span", { className: "tone-live", children: ["+", pr.additions] }), " ", _jsxs("span", { className: "tone-danger", children: ["-", pr.deletions] }), " \u00B7 ", pr.changedFiles, " files"] })] }));
}
export function DetailHeader({ row, onClose }) {
    const { pr, status } = row;
    return (_jsxs("header", { className: "panel-head", children: [_jsxs("div", { className: "panel-meta", children: [_jsx(PrStateIcon, { pr: pr }), _jsx(PrLink, { n: pr.number, className: "panel-number" }), _jsx(Truncate, { text: pr.branch, className: "panel-branch" }), _jsx(Button, { size: "sm", variant: "ghost", isIconOnly: true, "aria-label": "Close", onPress: onClose, children: _jsx(Cancel01Icon, { size: 16 }) })] }), _jsx("h2", { children: pr.title }), _jsx(StatusCallout, { status: status }), _jsx(DetailLinks, { pr: pr })] }));
}
//# sourceMappingURL=DetailHeader.js.map