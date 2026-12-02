import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Tooltip } from "@heroui/react";
import { useId, useLayoutEffect, useState, } from "react";
import { useBoardOverlayBoundary, useOpenUrl, usePrUrl } from "../lib/context.js";
import { tokens } from "../lib/text.js";
import { TextTip } from "./Tips.js";
/** A HeroUI tooltip whose trigger is the element itself, so absolutely placed marks keep their position. */
export function Hint({ content, children, disabled = false, ...trigger }) {
    const boundary = useBoardOverlayBoundary();
    return (_jsxs(Tooltip, { delay: 200, closeDelay: 0, isDisabled: disabled, children: [_jsx(Tooltip.Trigger, { ...trigger, children: children }), _jsx(Tooltip.Content, { ...boundary, placement: "top", className: "max-w-xl break-normal text-sm", children: content })] }));
}
/** Single-line text that reveals its full content on pointer or keyboard focus when cut. */
export function Truncate({ text, className = "" }) {
    const id = useId();
    const [cut, setCut] = useState(false);
    useLayoutEffect(() => {
        // HeroUI owns the trigger ref used for focus and positioning; preserve that ref.
        const element = document.getElementById(id);
        if (element === null) {
            return;
        }
        const measure = () => {
            setCut(element.scrollWidth > element.clientWidth);
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        element.ownerDocument.fonts.addEventListener("loadingdone", measure);
        return () => {
            observer.disconnect();
            element.ownerDocument.fonts.removeEventListener("loadingdone", measure);
        };
    }, [id, text, className]);
    return (_jsx(Hint, { id: id, content: _jsx(TextTip, { text: text }), disabled: !cut, className: `truncate ${className}`, onPointerEnter: (e) => {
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