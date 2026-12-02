import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { hasNonZeroNumber, hasText } from "../lib/values.js";
import { Loading03Icon } from "@theexperiencecompany/gaia-icons/solid-rounded";
import { useSnapshot } from "../lib/context.js";
import { agentAbsence, statusMeaning, waitingOn } from "../lib/explain.js";
import { formatClock, formatDuration, ms } from "../lib/time.js";
import { agentOnBranch, TOOL_NAME, workingOn } from "../lib/tools.js";
import { ToolIcon } from "./icons.js";
import { Tip } from "./Tips.js";
const LAST_WORDS_CHARS = 160;
/** A command an agent left running in the branch's worktree, and for how long. */
function CommandLine({ command, now }) {
    return (_jsxs("div", { className: "tip-agent", children: [_jsx(Loading03Icon, { size: 14, className: "spin" }), _jsx("span", { className: "truncate", children: command.command }), _jsxs("span", { className: "tip-dim num", children: ["running ", formatDuration(now - ms(command.startedAt))] })] }));
}
/** One agent session in a list: its tool, its tab title, and where it is now. */
function AgentLine({ session, pr }) {
    const here = workingOn(session, pr.branch);
    return (_jsxs("div", { className: "tip-agent", children: [_jsx(ToolIcon, { tool: session.tool, size: 14 }), _jsx("span", { className: "truncate", children: session.title }), _jsx("span", { className: "tip-dim num", children: here
                    ? "working now"
                    : session.state === "unknown"
                        ? "live state unknown"
                        : `idle since ${formatClock(ms(session.end))}` })] }));
}
/**
 * The row's state: what it means, what it is doing now, what comes next, whose move it is, and the agents that worked
 * on it. `withTitle` heads it with the PR's title, for the compact shipped rows where the title is all there is.
 */
export function StatusTip({ row, withTitle = false }) {
    const { status, pr } = row;
    const agentOn = agentOnBranch(row.sessions, pr.branch, pr.local);
    const now = ms(useSnapshot().generatedAt);
    const facts = [];
    if (hasText(status.fact)) {
        facts.push([status.kind === "live" ? "Live since" : "Now", status.fact]);
    }
    if (hasText(status.next) && status.next !== status.fact) {
        facts.push(["Next", status.next]);
    }
    const who = waitingOn(status, agentOn, pr);
    if (hasText(who)) {
        facts.push(["Waiting on", who]);
    }
    return (_jsx(Tip, { title: withTitle ? pr.title : _jsx("span", { className: `tone-${status.tone}`, children: status.text }), state: withTitle ? status.text : undefined, lead: statusMeaning(status, pr), facts: facts, listTitle: row.sessions.length || hasNonZeroNumber(pr.local?.agentCommands.length)
            ? "Agents on it"
            : undefined, list: [
            ...row.sessions.map((s) => _jsx(AgentLine, { session: s, pr: pr }, s.id)),
            ...(pr.local?.agentCommands ?? []).map((c) => (_jsx(CommandLine, { command: c, now: now }, c.startedAt + c.command))),
        ], hint: "Click the row for its full path to production and the conversation" }));
}
/** The agent chip: which session it is, whether it is on this branch right now, and what it last said. */
export function AgentTip({ session, pr, now }) {
    const here = workingOn(session, pr.branch);
    const facts = [["Folder", session.folder]];
    if (hasText(session.model)) {
        facts.push(["Model", session.model]);
    }
    if (session.lastWords) {
        facts.push([
            "Last said",
            `${formatDuration(now - ms(session.lastWords.at))} ago: ${session.lastWords.text.slice(0, LAST_WORDS_CHARS)}${session.lastWords.text.length > LAST_WORDS_CHARS ? "…" : ""}`,
        ]);
    }
    if (session.costUsd !== null) {
        facts.push(["Spent", `$${session.costUsd.toFixed(2)}`]);
    }
    if (session.contextPct !== null) {
        facts.push(["Context", `${Math.round(session.contextPct)}% full`]);
    }
    return (_jsx(Tip, { title: session.title, state: here
            ? "working now"
            : session.state === "running"
                ? "on another branch"
                : session.state === "unknown"
                    ? "live state unknown"
                    : `idle since ${formatClock(ms(session.end))}`, lead: here
            ? `A ${TOOL_NAME[session.tool]} session with this PR's branch checked out, working right now.`
            : session.state === "unknown"
                ? "Historical activity on this branch; current agent state is not established."
                : `A ${TOOL_NAME[session.tool]} session that worked on this branch earlier and is not on it now.`, facts: facts, hint: "Click the row for the conversation" }));
}
export function NoAgentTip({ row }) {
    const why = agentAbsence(row.lead, row.pr);
    return _jsx(Tip, { title: why.short, lead: why.detail });
}
export function AgentFixingTip() {
    return (_jsx(Tip, { title: "Agent fixing", lead: "An agent on this device has the branch checked out and is working, so the failure is being handled." }));
}
export function EjectedTip({ pr }) {
    const ejections = pr.markers.filter((m) => m.kind === "ejected");
    return (_jsx(Tip, { title: `Ejected ${ejections.length}×`, tone: "var(--danger)", lead: "The merge queue tested this PR on top of master and the entries ahead, the run failed, and GitHub took it out of the queue.", list: ejections.map((m) => (_jsxs("div", { children: [_jsx("span", { className: "num", children: formatClock(ms(m.at)) }), " ", _jsx("span", { className: "tip-dim", children: m.label })] }, m.at))), listTitle: "When" }));
}
/** Every PR in the stack, bottom first, read from the parent and child links. */
function stackMembers(root, byNumber) {
    const out = [];
    const walk = (p) => {
        out.push(p);
        for (const c of p.stackChildren) {
            const child = byNumber.get(c);
            if (child) {
                walk(child);
            }
        }
    };
    walk(root);
    return out;
}
export function StackTip({ row, prs }) {
    const stack = row.stack;
    const byNumber = new Map(prs.map((p) => [p.number, p]));
    const root = byNumber.get(stack.root);
    const members = root ? stackMembers(root, byNumber) : [row.pr];
    return (_jsx(Tip, { title: `Stack ${stack.index}`, state: `${stack.depth + 1} of ${stack.size}`, lead: "Stacked PRs build on each other and land bottom first, so a PR higher up waits for the ones below it.", listTitle: "Bottom first", list: members.map((p) => (_jsxs("div", { className: `tip-pr${p.number === row.pr.number ? " tip-strong" : ""}`, children: [_jsxs("span", { className: "num tip-dim", children: ["#", p.number] }), _jsx("span", { children: p.title })] }, p.number))) }));
}
export function ThreadsTip({ n }) {
    return (_jsx(Tip, { title: `${n} unresolved review ${n === 1 ? "thread" : "threads"}`, lead: "Comments on the PR nobody has resolved yet. Resolve them on GitHub before it merges." }));
}
/** For a landed PR: what the note after its bar is measuring. */
export function ShippedNoteTip() {
    return (_jsx(Tip, { title: "How it shipped", facts: [
            ["Queue", "how long its merge-queue run took"],
            ["Live after merge", "from the merge to the deploy finishing"],
        ] }));
}
//# sourceMappingURL=RowTips.js.map