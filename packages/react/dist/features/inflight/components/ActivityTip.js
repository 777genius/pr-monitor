import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { AlertCircleIcon, CheckmarkCircle02Icon, } from "@theexperiencecompany/gaia-icons/solid-rounded";
import { formatClock, formatDuration, ms } from "../lib/time.js";
import { TOOL_NAME } from "../lib/tools.js";
import { hasText } from "../lib/values.js";
import { Tip } from "./Tip.js";
/** Local marks that say what an agent did with the branch. */
const AGENT_MARKS = new Set(["commit", "push", "gate"]);
/** A message or a mark this close to a stretch of work belongs to it. */
const BURST_SLACK_MS = 60_000;
const SAID_CHARS = 160;
const SAID_SHOWN = 3;
function activityRuns(markers, within) {
    // The same check run several times in a row reads as one line with a count and its time range.
    const did = markers
        .filter((m) => AGENT_MARKS.has(m.kind) && within(m.at))
        .reduce((runs, m) => {
        const prev = runs.at(-1);
        if (prev && prev.m.label === m.label && prev.m.kind === m.kind) {
            prev.count += 1;
            prev.last = m.at;
            prev.ok &&= m.ok;
        }
        else {
            runs.push({ m, count: 1, last: m.at, ok: m.ok });
        }
        return runs;
    }, []);
    return did;
}
function activityFacts(session) {
    const facts = [
        ["Agent", `${TOOL_NAME[session.tool]} · ${session.folder}`],
    ];
    if (hasText(session.model)) {
        facts.push(["Model", session.model]);
    }
    if (session.costUsd !== null) {
        facts.push(["Spent", `$${session.costUsd.toFixed(2)} in the session`]);
    }
    if (session.contextPct !== null) {
        facts.push(["Context", `${Math.round(session.contextPct)}% full`]);
    }
    return facts;
}
function activitySections(did, said) {
    const sections = [];
    if (did.length) {
        sections.push({
            title: "What it did",
            body: did.map(({ m, count, last, ok }) => (_jsxs("div", { className: "tip-did", children: [ok ? (_jsx(CheckmarkCircle02Icon, { size: 13, className: "tone-live" })) : (_jsx(AlertCircleIcon, { size: 13, className: "tone-danger" })), _jsxs("span", { className: "truncate", children: [m.label, count > 1 && _jsxs("span", { className: "tip-dim num", children: [" \u00D7 ", count] })] }), _jsx("span", { className: "num tip-dim", children: count > 1
                            ? `${formatClock(ms(m.at))} to ${formatClock(ms(last))}`
                            : formatClock(ms(m.at)) })] }, m.at + m.kind))),
        });
    }
    if (said.length) {
        sections.push({
            title: "What was said",
            body: said.map((m) => (_jsxs("div", { className: "tip-said", children: [_jsxs("span", { className: "tip-dim num", children: [m.role === "user" ? "You" : "Agent", " \u00B7 ", formatClock(ms(m.at))] }), _jsxs("span", { className: "tip-said-text", children: [m.text.slice(0, SAID_CHARS), m.text.length > SAID_CHARS ? "…" : ""] })] }, m.at))),
        });
    }
    return sections;
}
/** One stretch of an agent's work on the branch: who, when, what it did, and what it said meanwhile. */
export function ActivityTip({ session, burst, pr, }) {
    const from = ms(burst[0]);
    const to = ms(burst[1]);
    const within = (at) => ms(at) >= from - BURST_SLACK_MS && ms(at) <= to + BURST_SLACK_MS;
    const did = activityRuns(pr.markers, within);
    const said = session.recent.filter((m) => within(m.at)).slice(-SAID_SHOWN);
    const now = session.state === "running" && session.branch === pr.branch && burst[1] === session.end;
    const facts = activityFacts(session);
    const sections = activitySections(did, said);
    return (_jsx(Tip, { mark: { kind: "activity" }, title: session.title, state: now
            ? "working now"
            : session.state === "running"
                ? "on another branch now"
                : session.state === "unknown"
                    ? "live state unknown"
                    : "idle now", lead: now
            ? `Working on this branch now, for ${formatDuration(to - from)} so far, since ${formatClock(from)}.`
            : `Worked on this branch for ${formatDuration(to - from)}, from ${formatClock(from)} to ${formatClock(to)}.`, facts: facts, sections: sections, hint: "Click the row for the whole conversation" }));
}
//# sourceMappingURL=ActivityTip.js.map