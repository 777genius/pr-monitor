import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { AlertCircleIcon, CheckmarkCircle02Icon, CloudUploadIcon, GitBranchIcon, PencilEdit02Icon, } from "@theexperiencecompany/gaia-icons/solid-rounded";
import { formatDuration, ms } from "../lib/time.js";
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
function Fact({ icon, tone, children, sub, }) {
    return (_jsxs("div", { className: `local-fact tone-${tone}`, children: [_jsx("span", { className: "local-fact-icon", children: icon }), _jsxs("span", { className: "local-fact-body", children: [_jsx("span", { className: "local-fact-main", children: children }), Boolean(sub) && _jsx("span", { className: "local-fact-sub", children: sub })] })] }));
}
function CommandFacts({ local, now }) {
    return local.agentCommands.slice(0, 5).map((command, index) => (_jsxs(Fact, { icon: _jsx(AlertCircleIcon, { size: 16 }), tone: "attention", sub: `Started ${formatDuration(Math.max(0, now - ms(command.startedAt)))} ago`, children: [command.command, " running"] }, `${command.startedAt}-${index}`)));
}
function PushFact({ local }) {
    return local.unpushed === null ? (_jsx(Fact, { icon: _jsx(CloudUploadIcon, { size: 16 }), tone: "attention", children: local.trackingVerified === false ? "Upstream not verified" : "Never pushed" })) : local.unpushed > 0 ? (_jsxs(Fact, { icon: _jsx(CloudUploadIcon, { size: 16 }), tone: "attention", sub: "Commits ahead of the verified upstream reference", children: [plural(local.unpushed, "commit"), " not pushed"] })) : (_jsx(Fact, { icon: _jsx(CheckmarkCircle02Icon, { size: 16 }), tone: "muted", children: "Everything committed is pushed" }));
}
function WorktreeFact({ local }) {
    return local.uncommitted > 0 ? (_jsxs(Fact, { icon: _jsx(PencilEdit02Icon, { size: 16 }), tone: "attention", sub: local.submodulesExcluded === true
            ? "Excludes nested submodule contents"
            : "Changes in the worktree that no commit holds yet", children: [plural(local.uncommitted, "file"), " changed, not committed"] })) : (_jsx(Fact, { icon: _jsx(CheckmarkCircle02Icon, { size: 16 }), tone: "muted", children: local.submodulesExcluded === true
            ? "No changed files observed (submodules excluded)"
            : "Worktree clean" }));
}
function BehindFact({ local }) {
    return (local.behindMaster !== null &&
        !local.mergeChecked && (_jsx(Fact, { icon: _jsx(GitBranchIcon, { size: 16 }), tone: local.behindMaster > 0 ? "attention" : "muted", children: local.behindMaster > 0
            ? `${plural(local.behindMaster, "commit")} behind verified default branch`
            : "No commits behind verified default branch" })));
}
function MergeFact({ local }) {
    return !local.mergeChecked ? (_jsx(Fact, { icon: _jsx(GitBranchIcon, { size: 16 }), tone: "muted", children: "Conflict preview unavailable" })) : local.conflicts.length > 0 ? (_jsxs(Fact, { icon: _jsx(AlertCircleIcon, { size: 16 }), tone: "danger", sub: _jsx("span", { className: "conflicts", children: local.conflicts.map((f) => (_jsx("span", { children: f }, f))) }), children: ["Committed-tree conflicts with default branch in ", plural(local.conflicts.length, "file")] })) : (_jsx(Fact, { icon: _jsx(GitBranchIcon, { size: 16 }), tone: "ready", sub: local.behindMaster === null
            ? "Base distance unknown"
            : local.behindMaster
                ? `${plural(local.behindMaster, "commit")} behind base`
                : "Up to date with base", children: "Committed-tree preview: no conflicts" }));
}
/** The branch on this machine against what CI and master have seen: the things that make a green check stale. */
export function LocalCard({ local, now }) {
    const name = local.worktree.split("/").at(-1) ?? "";
    // Claude Code's isolated subagent worktrees are named agent-<id>; the id means nothing to a person.
    const folder = name.startsWith("agent-") ? "subagent worktree" : name;
    return (_jsxs("div", { className: "card", children: [_jsxs("div", { className: "card-head", children: [_jsx("span", { className: "card-title", children: "On this device" }), _jsx("span", { className: "pill tone-muted", children: folder })] }), _jsxs("div", { className: "local-facts", children: [_jsx(CommandFacts, { local: local, now: now }), _jsx(PushFact, { local: local }), _jsx(WorktreeFact, { local: local }), _jsx(BehindFact, { local: local }), _jsx(MergeFact, { local: local })] })] }));
}
//# sourceMappingURL=LocalCard.js.map