import { jsx as _jsx } from "react/jsx-runtime";
import { AlertCircleIcon, CancelCircleIcon, CheckmarkCircle02Icon, Clock01Icon, Comment01Icon, ComputerTerminal01Icon, GitMergeIcon, GitPullRequestClosedIcon, GitPullRequestDraftIcon, GitPullRequestIcon, Loading03Icon, Queue01Icon, CloudUploadIcon, Globe02Icon, } from "@theexperiencecompany/gaia-icons/solid-rounded";
import { CLAUDE_CODE_PATH } from "../lib/claude-code-mark.js";
import { prStateLabel } from "../lib/explain.js";
import { TOOL_NAME } from "../lib/tools.js";
const conductorLogo = new URL("../assets/conductor.png", import.meta.url).href;
const opencodeLogo = new URL("../assets/opencode.png", import.meta.url).href;
const STATUS_ICON = {
    live: Globe02Icon,
    deploying: CloudUploadIcon,
    building: CloudUploadIcon,
    merged: GitMergeIcon,
    queued: Queue01Icon,
    checks: Loading03Icon,
    failed: AlertCircleIcon,
    ejected: AlertCircleIcon,
    green: CheckmarkCircle02Icon,
    threads: Comment01Icon,
    draft: GitPullRequestDraftIcon,
    working: ComputerTerminal01Icon,
    open: Clock01Icon,
    closed: CancelCircleIcon,
};
export function StatusIcon({ kind, size = 16 }) {
    const Icon = STATUS_ICON[kind];
    return _jsx(Icon, { size: size, ...(kind === "checks" ? { className: "spin" } : {}) });
}
/** GitHub's own vocabulary: the icon says open, draft, merged or closed before any text does. */
export function PrStateIcon({ pr, size = 17 }) {
    const label = prStateLabel(pr);
    const Icon = pr.state === "merged"
        ? GitMergeIcon
        : pr.state === "closed"
            ? GitPullRequestClosedIcon
            : pr.isDraft
                ? GitPullRequestDraftIcon
                : GitPullRequestIcon;
    const tone = pr.state === "open" ? (pr.isDraft ? "draft" : "open") : pr.state;
    return (_jsx("span", { className: `pr-icon ${tone}`, role: "img", "aria-label": label, children: _jsx(Icon, { size: size }) }));
}
/** Claude Code's brand colour, as simple-icons records it. */
const CLAUDE_CODE_HEX = "#D97757";
function BrandPath({ path, size, color }) {
    return (_jsx("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: color, "aria-hidden": "true", children: _jsx("path", { d: path }) }));
}
export function ToolIcon({ tool, size = 16 }) {
    const icon = tool === "conductor" ? (_jsx("img", { src: conductorLogo, width: size, height: size, alt: "" })) : tool === "claude-code" ? (_jsx(BrandPath, { path: CLAUDE_CODE_PATH, size: size, color: CLAUDE_CODE_HEX })) : tool === "opencode" ? (_jsx("img", { src: opencodeLogo, width: size, height: size, alt: "" })) : (_jsx(ComputerTerminal01Icon, { size: size }));
    return (_jsx("span", { className: "tool-icon", title: TOOL_NAME[tool], style: { width: size, height: size }, children: icon }));
}
//# sourceMappingURL=icons.js.map