import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { ArrowUpRight01Icon, Cancel01Icon } from "@theexperiencecompany/gaia-icons/solid-rounded";
import { Button } from "@heroui/react";
import { useOpenUrl } from "../lib/context.js";
import { formatClock, formatDuration, ms } from "../lib/time.js";
import { hasText } from "../lib/values.js";
import { PrLink } from "./Text.js";
import { nodeDuration } from "./run-geometry.js";
function SheetActions({ span, onClose }) {
    const openUrl = useOpenUrl();
    return (_jsxs("div", { className: "sheet-actions", children: [hasText(span.url) && (_jsxs(Button, { size: "sm", variant: "tertiary", onPress: () => {
                    openUrl(span.url);
                }, children: ["Open on GitHub ", _jsx(ArrowUpRight01Icon, { size: 12 })] })), _jsx(Button, { size: "sm", variant: "ghost", isIconOnly: true, "aria-label": "Close run graph", onPress: onClose, children: _jsx(Cancel01Icon, { size: 16 }) })] }));
}
export function RunSheetHeader({ pr, span, flow, now, onClose, }) {
    const wall = (hasText(span.end) ? ms(span.end) : now) - ms(span.start);
    const hold = flow.holdingUp;
    return (_jsxs("header", { className: "sheet-head", children: [_jsxs("div", { className: "sheet-title", children: [_jsx(PrLink, { n: pr.number, className: "sheet-pr" }), _jsx("span", { className: "sheet-name", children: span.label }), _jsx("span", { className: `sheet-outcome o-${hasText(span.end) ? span.outcome : "running"}`, children: hasText(span.end) ? span.outcome : "running" })] }), _jsxs("div", { className: "sheet-facts num", children: [_jsxs("span", { children: [formatClock(ms(span.start)), ", ", formatDuration(wall), " ", hasText(span.end) ? "wall clock" : "so far"] }), _jsx("span", { children: flow.ran === flow.total
                            ? `${flow.ran} jobs`
                            : `${flow.ran} of ${flow.total} jobs so far` }), hold && (_jsxs("span", { children: [hasText(span.end) ? "slowest" : "waiting on", " ", _jsx("b", { children: hold.label }), nodeDuration(hold, now) !== null && ` at ${formatDuration(nodeDuration(hold, now))}`] })), _jsxs("span", { className: "sheet-key", children: [_jsx("i", { className: "key-critical" }), " Longest chain: each job waited on the one before, so together they set how long the run took"] })] }), _jsx(SheetActions, { span: span, onClose: onClose })] }));
}
//# sourceMappingURL=RunSheetHeader.js.map