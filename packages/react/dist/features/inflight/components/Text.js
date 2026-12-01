import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Tooltip } from "@heroui/react";
import { useState } from "react";
import { useOpenUrl, usePrUrl } from "../lib/context.js";
import { tokens } from "../lib/text.js";
import { TextTip } from "./Tips.js";
/** A HeroUI tooltip whose trigger is the element itself, so absolutely placed marks keep their position. */
export function Hint({ content, children, disabled = false, ...trigger }) {
    return (_jsxs(Tooltip, { delay: 200, closeDelay: 0, isDisabled: disabled, children: [_jsx(Tooltip.Trigger, { ...trigger, children: children }), _jsx(Tooltip.Content, { placement: "top", className: "max-w-xl break-normal text-sm", children: content })] }));
}
/** Single-line text that shows its full content on hover whenever it had to be cut. */
export function Truncate({ text, className = "" }) {
    const [cut, setCut] = useState(false);
    return (_jsx(Hint, { content: _jsx(TextTip, { text: text }), disabled: !cut, className: `truncate ${className}`, onPointerEnter: (e) => {
            setCut(e.currentTarget.scrollWidth > e.currentTarget.clientWidth);
        }, children: text }));
}
/** Text with every "#1234" turned into a link to that PR. */
export function Linked({ text }) {
    return (_jsx(_Fragment, { children: tokens(text, /(#\d+)/).map(({ part, at }) => {
            const m = /^#(\d+)$/.exec(part);
            return m ? _jsx(PrLink, { n: Number(m[1]) }, at) : _jsx("span", { children: part }, at);
        }) }));
}
/** Every PR number on the board opens that PR on GitHub. */
export function PrLink({ n, className = "" }) {
    const url = usePrUrl();
    const openUrl = useOpenUrl();
    return (_jsxs("a", { className: `pr-link num ${className}`, href: url(n), target: "_blank", rel: "noreferrer", onClick: (e) => {
            e.preventDefault();
            e.stopPropagation();
            openUrl(url(n));
        }, children: ["#", n] }));
}
//# sourceMappingURL=Text.js.map