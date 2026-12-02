import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { hasText } from "../lib/values.js";
import { KeyRow } from "./Key.js";
/** Every tooltip has the same skeleton: a title with its state, label/value facts, one list, and what a click does. */
export function Tip({ title, state, tone, lead, facts, list, listTitle, sections, hint, mark, wide = false, }) {
    return (_jsxs("div", { className: `tip${wide ? " tip-wide" : ""}`, children: [mark && _jsx(KeyRow, { mark: mark }), _jsxs("div", { className: "tip-head", children: [_jsx("span", { className: "tip-title", style: hasText(tone) ? { color: tone } : undefined, children: title }), hasText(state) && _jsx("span", { className: "tip-state", children: state })] }), Boolean(lead) && _jsx("p", { className: "tip-lead", children: lead }), facts && facts.length > 0 && (_jsx("dl", { className: "tip-facts", children: facts.map(([k, v]) => (_jsxs("div", { children: [_jsx("dt", { children: k }), _jsx("dd", { className: "num", children: v })] }, k))) })), list && list.length > 0 && (_jsxs("div", { className: "tip-section", children: [hasText(listTitle) && _jsx("div", { className: "tip-section-title", children: listTitle }), _jsx("div", { className: "tip-list", children: list })] })), sections?.map((s) => (_jsxs("div", { className: "tip-section", children: [_jsx("div", { className: "tip-section-title", children: s.title }), s.body] }, s.title))), hasText(hint) && _jsx("div", { className: "tip-hint", children: hint })] }));
}
export function TextTip({ text }) {
    return _jsx("div", { className: "tip tip-text", children: text });
}
//# sourceMappingURL=Tip.js.map