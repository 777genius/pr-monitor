import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { hasText } from "../lib/values.js";
import { Disclosure } from "@heroui/react";
import { Globe02Icon } from "@theexperiencecompany/gaia-icons/solid-rounded";
import { memo, useState } from "react";
import { formatClock, formatDay, HOUR, tickStep } from "../lib/time.js";
import { StatusIcon, ToolIcon } from "./icons.js";
import { Hint } from "./Text.js";
import { useOpenUrl } from "../lib/context.js";
import { DeployTip, Tip } from "./Tips.js";
import { RowLabel } from "./RowLabel.js";
import { Track } from "./Track.js";
function Axis({ scale, now, deploys }) {
    const openUrl = useOpenUrl();
    const step = tickStep(scale.pxPerMin);
    const ticks = [];
    for (let t = Math.ceil(scale.start / step) * step; t <= scale.end; t += step) {
        ticks.push(t);
    }
    return (_jsxs("div", { className: "axis", style: { width: scale.width }, children: [ticks.map((t) => {
                const d = new Date(t);
                const midnight = d.getHours() === 0 && d.getMinutes() === 0;
                return (_jsx("div", { className: `tick-label num${t % HOUR === 0 ? " hour" : ""}`, style: { left: scale.x(t) }, children: midnight ? _jsx("span", { className: "day", children: formatDay(t) }) : formatClock(t) }, t));
            }), deploys.map((d) => (_jsx(Hint, { content: _jsx(DeployTip, { deploy: d }), className: "deploy-mark", "aria-label": `Deploy at ${formatClock(d.at)}`, style: { left: scale.x(d.at) }, onClick: () => {
                    openUrl(d.url);
                }, children: _jsx(Globe02Icon, { size: 12 }) }, d.at))), _jsx("div", { className: "now-label num", style: { left: scale.x(now) }, children: formatClock(now) })] }));
}
/** Behind the rows: now, the time still to come, and the day boundary. The axis carries the hours and deploys. */
function Grid({ scale, now }) {
    const midnights = [];
    const first = new Date(scale.start);
    first.setHours(24, 0, 0, 0);
    for (let t = first.getTime(); t <= scale.end; t += 24 * HOUR) {
        midnights.push(t);
    }
    return (_jsxs("div", { className: "grid", style: { width: scale.width }, children: [midnights.map((t) => (_jsx("div", { className: "gridline midnight", style: { left: scale.x(t) } }, t))), _jsx("div", { className: "future", style: { left: scale.x(now) } }), _jsx("div", { className: "now-line", style: { left: scale.x(now) } })] }));
}
function SectionTitle({ group }) {
    return (_jsxs("span", { className: "section-title", children: [_jsx("span", { className: `section-icon tone-${group.tone}`, children: group.session ? (_jsx(ToolIcon, { tool: group.session.tool, size: 18 })) : (_jsx(StatusIcon, { kind: group.icon, size: 15 })) }), _jsx(Hint, { content: _jsx(Tip, { title: group.title, lead: group.explain }), disabled: !hasText(group.explain), className: "section-name", children: group.title }), _jsx("span", { className: "section-count num", children: group.rows.length }), hasText(group.summary) && (_jsx(Hint, { content: _jsx(Tip, { title: group.summary, lead: group.summaryExplain }), disabled: !hasText(group.summaryExplain), className: `section-summary${group.session?.state === "running" ? " tone-live" : ""}`, children: group.summary })), _jsx(Disclosure.Indicator, { className: "chev" })] }));
}
const BoardRow = memo(function BoardRow({ row, history, selected, showState, stackAbove, stackBelow, scale, now, onSelect, onOpenRun, }) {
    return (_jsxs("div", { "data-pr": row.pr.number, className: `row${selected ? " selected" : ""}`, role: "button", tabIndex: 0, "aria-pressed": selected, onClick: () => {
            onSelect(row.pr.number);
        }, onKeyDown: (e) => {
            if (e.key !== "Enter" && e.key !== " ") {
                return;
            }
            e.preventDefault();
            onSelect(row.pr.number);
        }, children: [_jsx("div", { className: "gutter", children: _jsx(RowLabel, { row: row, history: history, showState: showState, stackAbove: stackAbove, stackBelow: stackBelow }) }), _jsx(Track, { row: row, scale: scale, now: now, history: history, onOpenRun: onOpenRun })] }));
});
const sameStack = (a, b) => Boolean(a?.stack && b?.stack && a.stack.root === b.stack.root);
function TimelineSection({ group: g, collapsed, onToggle, selected, showState, scale, now, onSelect, onOpenRun, }) {
    return (_jsxs(Disclosure, { className: `section${g.history ? " history" : ""}${collapsed ? " collapsed" : ""}`, isExpanded: !collapsed, onExpandedChange: () => {
            onToggle(g.key);
        }, children: [_jsx(Disclosure.Heading, { className: "section-heading", children: _jsx(Disclosure.Trigger, { className: "section-head", children: _jsx(SectionTitle, { group: g }) }) }), _jsx(Disclosure.Content, { children: _jsx(Disclosure.Body, { className: "section-body", children: g.rows.map((row, i) => (_jsx(BoardRow, { row: row, history: g.history, selected: selected === row.pr.number, showState: showState, stackAbove: sameStack(g.rows[i - 1], row), stackBelow: sameStack(row, g.rows[i + 1]), scale: scale, now: now, onSelect: onSelect, onOpenRun: onOpenRun }, row.pr.number))) }) })] }));
}
export const Timeline = memo(function Timeline({ groups, deploys, scale, now, selected, showState, onSelect, onOpenRun, scrollRef, stale, }) {
    const [toggled, setToggled] = useState(new Set());
    const isCollapsed = (g) => g.history !== toggled.has(g.key);
    const toggle = (key) => {
        setToggled((prev) => {
            const next = new Set(prev);
            if (next.has(key)) {
                next.delete(key);
            }
            else {
                next.add(key);
            }
            return next;
        });
    };
    return (_jsx("main", { className: `board${stale ? " stale" : ""}`, children: _jsx("div", { className: "scroller", ref: scrollRef, children: _jsxs("div", { className: "canvas", style: { width: `calc(var(--gutter) + ${scale.width}px)` }, children: [_jsxs("div", { className: "axis-row", children: [_jsx("div", { className: "corner" }), _jsx(Axis, { scale: scale, now: now, deploys: deploys })] }), _jsxs("div", { className: "body", children: [_jsx(Grid, { scale: scale, now: now }), groups.map((g) => (_jsx(TimelineSection, { group: g, collapsed: isCollapsed(g), onToggle: toggle, selected: selected, showState: showState, scale: scale, now: now, onSelect: onSelect, onOpenRun: onOpenRun }, g.key)))] })] }) }) }));
});
//# sourceMappingURL=Timeline.js.map