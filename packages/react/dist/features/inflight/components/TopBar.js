import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { TopBarControls } from "./TopBarControls.js";
import { TimeSplitChip } from "./TopBarStats.js";
import { TopBarLanded, TopBarNeeds, TopBarNext } from "./TopBarSummary.js";
export function TopBar({ summary, registry, split, accuracy, onJump, ...controls }) {
    return (_jsxs("header", { className: "topbar", children: [_jsx(TopBarNeeds, { summary: summary }), _jsx(TopBarNext, { summary: summary, accuracy: accuracy, now: controls.now, onJump: onJump }), _jsx(TopBarLanded, { summary: summary, registry: registry }), _jsx(TimeSplitChip, { split: split }), _jsx(TopBarControls, { ...controls })] }));
}
//# sourceMappingURL=TopBar.js.map