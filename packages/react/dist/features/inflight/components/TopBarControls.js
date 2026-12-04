import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Button, Dropdown, Label, Popover } from "@heroui/react";
import { MinusSignIcon, PlusSignIcon, SlidersHorizontalIcon, } from "@theexperiencecompany/gaia-icons/solid-rounded";
import { useBoardOverlayBoundary } from "../lib/context.js";
import { GROUP_LABEL, ORDER_LABEL } from "../lib/derive.js";
import { RefreshButton } from "./RefreshButton.js";
import { FreshnessStamp } from "./TopBarStats.js";
function Choice({ label, value, options, onChange, }) {
    const boundary = useBoardOverlayBoundary();
    return (_jsxs("div", { className: "display-row", children: [_jsx(Label, { children: label }), _jsxs(Dropdown, { children: [_jsx(Button, { size: "sm", variant: "tertiary", children: options[value] }), _jsx(Dropdown.Popover, { ...boundary, placement: "bottom end", children: _jsx(Dropdown.Menu, { "aria-label": label, selectionMode: "single", selectedKeys: new Set([value]), onAction: (key) => {
                                onChange(String(key));
                            }, children: Object.keys(options).map((k) => (_jsxs(Dropdown.Item, { id: k, textValue: options[k], children: [options[k], _jsx(Dropdown.ItemIndicator, {})] }, k))) }) })] })] }));
}
export function TopBarControls({ now, wall, refresh, fresh, group, order, onGroup, onOrder, onZoom, onNow, onRefresh, }) {
    const boundary = useBoardOverlayBoundary();
    return (_jsxs("div", { className: "tb-controls", children: [_jsxs(Popover, { children: [_jsxs(Button, { size: "sm", variant: "tertiary", children: [_jsx(SlidersHorizontalIcon, { size: 15 }), "Display"] }), _jsx(Popover.Content, { ...boundary, placement: "bottom end", className: "display-pop", children: _jsxs(Popover.Dialog, { children: [_jsx(Choice, { label: "Grouping", value: group, options: GROUP_LABEL, onChange: onGroup }), _jsx(Choice, { label: "Ordering", value: order, options: ORDER_LABEL, onChange: onOrder })] }) })] }), _jsx(Button, { size: "sm", variant: "tertiary", isIconOnly: true, "aria-label": "Zoom out", onPress: () => {
                    onZoom(1 / 1.4);
                }, children: _jsx(MinusSignIcon, { size: 15 }) }), _jsx(Button, { size: "sm", variant: "tertiary", isIconOnly: true, "aria-label": "Zoom in", onPress: () => {
                    onZoom(1.4);
                }, children: _jsx(PlusSignIcon, { size: 15 }) }), _jsx(Button, { size: "sm", variant: "tertiary", onPress: onNow, children: "Now" }), _jsx(RefreshButton, { refresh: refresh, wall: wall, onRefresh: onRefresh }), _jsx(FreshnessStamp, { fresh: fresh, now: now })] }));
}
//# sourceMappingURL=TopBarControls.js.map