import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { hasText } from "../lib/values.js";
import { Button, Tooltip } from "@heroui/react";
import { useBoardOverlayBoundary } from "../lib/context.js";
import { AlertCircleIcon, CheckmarkCircle02Icon, Loading03Icon, RefreshIcon, } from "@theexperiencecompany/gaia-icons/solid-rounded";
import { useEffect, useState } from "react";
import { formatClock, formatDuration, ms } from "../lib/time.js";
const TRIGGER = {
    startup: "opening the monitor",
    poll: "the scheduled refresh",
    webhook: "a GitHub webhook",
    button: "the Refresh button",
};
function StepRow({ step, wall }) {
    const took = (hasText(step.end) ? ms(step.end) : wall) - ms(step.start);
    const state = step.failed ? "failed" : hasText(step.end) ? "done" : "running";
    return (_jsxs("div", { className: `refresh-step s-${state}`, children: [_jsx("span", { className: "refresh-icon", children: state === "failed" ? (_jsx(AlertCircleIcon, { size: 13 })) : state === "done" ? (_jsx(CheckmarkCircle02Icon, { size: 13 })) : (_jsx(Loading03Icon, { size: 13, className: "spin" })) }), _jsx("span", { className: "refresh-name", children: step.name }), _jsx("span", { className: "refresh-detail num", children: step.detail }), _jsx("span", { className: "refresh-time num", children: step.cached ? "cached" : formatDuration(took) })] }));
}
function RefreshTip({ refresh, wall, error, }) {
    if (!refresh) {
        return (_jsx("div", { className: "tip", children: error ?? "No GitHub refresh has run since this page opened." }));
    }
    const running = refresh.endedAt === null;
    const took = (hasText(refresh.endedAt) ? ms(refresh.endedAt) : wall) - ms(refresh.startedAt);
    return (_jsxs("div", { className: "tip tip-wide refresh-tip", children: [_jsxs("div", { className: "tip-head", children: [_jsx("span", { className: `tip-title${hasText(refresh.error) ? " tone-danger" : ""}`, children: running
                            ? "Refreshing from GitHub"
                            : hasText(refresh.error)
                                ? "Last refresh failed"
                                : "Last refresh" }), _jsx("span", { className: "tip-state num", children: running
                            ? `${formatDuration(took)} so far`
                            : `${formatClock(ms(refresh.endedAt))}, took ${formatDuration(took)}` })] }), _jsxs("p", { className: "tip-lead", children: ["Started by ", TRIGGER[refresh.trigger], ". The desktop host refreshes authorized repository observations; unavailable sources remain explicitly unknown."] }), _jsx("div", { className: "refresh-steps", children: refresh.steps.map((s) => (_jsx(StepRow, { step: s, wall: wall }, s.name))) }), hasText(refresh.error ?? error) && (_jsx("div", { className: "tip-dim tone-danger", children: refresh.error ?? error }))] }));
}
const TICK_MS = 1_000;
/** This browser's clock, ticking every second only while `active`, so a running refresh's timers count up smoothly. */
function useTicking(active, wall) {
    const [now, setNow] = useState(wall);
    useEffect(() => {
        if (!active) {
            return;
        }
        const id = setInterval(() => {
            setNow(Date.now());
        }, TICK_MS);
        return () => {
            clearInterval(id);
        };
    }, [active]);
    return active ? Math.max(now, wall) : wall;
}
/** Refresh, with the server's refresh shown step by step: open while it runs, and on hover afterwards. */
export function RefreshButton({ refresh, wall, onRefresh, }) {
    const boundary = useBoardOverlayBoundary();
    const [hovered, setHovered] = useState(false);
    const [pressed, setPressed] = useState(false);
    const [error, setError] = useState(null);
    const open = hovered || pressed;
    const clock = useTicking(open && refresh?.endedAt === null, wall);
    const press = () => {
        setPressed(true);
        setError(null);
        onRefresh()
            .catch((e) => {
            setError(String(e));
        })
            .finally(() => {
            setPressed(false);
        });
    };
    return (_jsxs(Tooltip, { isOpen: open, onOpenChange: setHovered, delay: 200, closeDelay: 0, children: [_jsxs(Button, { size: "sm", variant: "tertiary", isPending: pressed, onPress: press, ...(hasText(error) ? { className: "tone-danger" } : {}), children: [!pressed && _jsx(RefreshIcon, { size: 15 }), pressed ? "Refreshing" : hasText(error) ? "Refresh failed" : "Refresh"] }), _jsx(Tooltip.Content, { ...boundary, placement: "bottom end", className: "max-w-xl break-normal text-sm", children: _jsx(RefreshTip, { refresh: refresh, wall: clock, error: error }) })] }));
}
//# sourceMappingURL=RefreshButton.js.map