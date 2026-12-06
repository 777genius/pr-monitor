import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Button, Tooltip } from "@heroui/react";
import { AlertCircleIcon, Globe02Icon } from "@theexperiencecompany/gaia-icons/solid-rounded";
import { useBoardOverlayBoundary, useSnapshot } from "../lib/context.js";
import { formatClock, formatEta, formatIn } from "../lib/time.js";
import { hasNonZeroNumber } from "../lib/values.js";
import { LiveImages } from "./ImageList.js";
import { Hint } from "./Text.js";
import { Tip } from "./Tips.js";
import { AccuracyChip, PrList } from "./TopBarStats.js";
const NEXT_SHOWN = 3;
export function TopBarNeeds({ summary }) {
    const { ready, failing, review } = summary.needYou;
    const coverage = useSnapshot().evidenceCoverage;
    const partialNeeds = coverage !== undefined &&
        (coverage.checks !== "complete" ||
            coverage.agents !== "complete" ||
            coverage.reviews !== "complete");
    const needs = ready + failing + review;
    const parts = [
        ready && `${ready} to queue`,
        failing && `${failing} failing, nobody fixing`,
        review && `${review} in review`,
    ].filter(Boolean);
    return (_jsxs(Hint, { className: `tb-block tb-needs${needs ? "" : " calm"}`, content: _jsx(Tip, { wide: true, title: needs
                ? `${needs} ${needs === 1 ? "PR needs" : "PRs need"} you`
                : partialNeeds
                    ? "No confirmed items; evidence incomplete"
                    : "Nothing needs you", lead: "PRs only a person can move: green but not in the merge queue, failing with no agent on them, or holding unresolved review threads.", list: summary.needYou.prs.length
                ? [_jsx(PrList, { prs: summary.needYou.prs }, "prs")]
                : undefined }), children: [_jsx(AlertCircleIcon, { size: 16 }), _jsx("span", { className: "tb-n num", children: needs }), _jsx("span", { className: "tb-label", children: needs === 1 ? "needs you" : "need you" }), (parts.length > 0 || partialNeeds) && (_jsx("span", { className: "tb-sub", children: [...parts, ...(partialNeeds ? ["partial evidence"] : [])].join(" · ") }))] }));
}
export function TopBarNext({ summary, accuracy, now, onJump, }) {
    const boundary = useBoardOverlayBoundary();
    const coverage = useSnapshot().evidenceCoverage;
    const productionUnknown = coverage !== undefined && coverage.production !== "complete";
    return (_jsxs("div", { className: "tb-block tb-next", children: [_jsx(Globe02Icon, { size: 16 }), _jsx("span", { className: "tb-label", children: "Next live" }), _jsx(AccuracyChip, { accuracy: accuracy }), summary.next.length === 0 && (_jsx("span", { className: "tb-sub", children: productionUnknown ? "production evidence incomplete" : "nothing on its way" })), summary.next.slice(0, NEXT_SHOWN).map((n) => (_jsxs(Tooltip, { delay: 200, closeDelay: 0, children: [_jsxs(Button, { size: "sm", variant: "ghost", className: "tb-next-item", onPress: () => {
                            onJump(n.pr);
                        }, children: [_jsxs("span", { className: "num", children: ["#", n.pr] }), _jsx("span", { className: "num tb-at", children: formatIn(n.at, now) })] }), _jsx(Tooltip.Content, { ...boundary, placement: "bottom", className: "max-w-xl break-normal text-sm", children: _jsx(Tip, { title: n.title, state: n.stage, facts: [["Live", formatEta(n.at, now)]], hint: "Click to jump to the row" }) })] }, n.pr)))] }));
}
export function TopBarLanded({ summary, registry }) {
    return (_jsxs(Hint, { className: "tb-block tb-landed", content: _jsx(Tip, { wide: true, title: `${summary.landed} landed`, lead: "PRs merged in the window, newest first: live in production, or merged with nothing to deploy where it says so.", list: [_jsx(PrList, { prs: summary.landedPrs }, "prs")], sections: registry.live.length
                ? [
                    {
                        title: registry.live.some((item) => item.observationOnly === true)
                            ? "Production source observations"
                            : "Production runs now",
                        body: _jsx(LiveImages, { live: registry.live }),
                    },
                ]
                : undefined }), children: [_jsx("span", { className: "tb-n num", children: summary.landed }), _jsx("span", { className: "tb-label", children: "landed" }), hasNonZeroNumber(summary.lastDeploy) && (_jsxs("span", { className: "tb-sub num", children: ["last deploy ", formatClock(summary.lastDeploy)] }))] }));
}
//# sourceMappingURL=TopBarSummary.js.map