import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { hasText } from "../lib/values.js";
import { Button, ScrollShadow } from "@heroui/react";
import { ArrowUpRight01Icon } from "@theexperiencecompany/gaia-icons/solid-rounded";
import { useEffect, useRef } from "react";
import { formatDuration, ms } from "../lib/time.js";
import { useOpenUrl, useSessionActions } from "../lib/context.js";
import { TOOL_NAME, workingOn } from "../lib/tools.js";
import { ToolIcon } from "./icons.js";
import { tokens } from "../lib/text.js";
import { Hint, Truncate } from "./Text.js";
import { TextTip } from "./Tips.js";
/** Above this share of its context window an agent is close to compacting and losing detail. */
const CONTEXT_WARN_PCT = 80;
function agentState(s, branch, now) {
    if (workingOn(s, branch)) {
        return { text: s.activity_state === "tool" ? "running a tool" : "working now", tone: "live" };
    }
    if (s.state === "running") {
        return { text: "working on another branch", tone: "neutral" };
    }
    if (s.state === "unknown") {
        return { text: "live state unknown", tone: "muted" };
    }
    if (s.state === "waiting" || s.activity_state === "waiting") {
        return { text: "waiting for you", tone: "attention" };
    }
    return { text: `idle ${formatDuration(now - ms(s.end))}`, tone: "muted" };
}
/** Who is on this PR, what it last said, and what it costs to keep it there. */
export function AgentCard({ session, branch, now, showObservedTokens, }) {
    const state = agentState(session, branch, now);
    return (_jsxs("div", { className: "card", children: [_jsxs("div", { className: "card-head", children: [_jsx(ToolIcon, { tool: session.tool, size: 20 }), _jsx(Truncate, { text: session.title, className: "card-title" }), _jsxs("span", { className: `pill tone-${state.tone}`, children: [state.tone === "live" && _jsx("span", { className: "pulse" }), state.text] })] }), session.recent.length > 0 ? (_jsx(Conversation, { session: session, now: now })) : (session.lastWords && (_jsxs(Hint, { content: _jsx(TextTip, { text: session.lastWords.text }), className: "quote", children: [_jsx("span", { className: "quote-text", children: session.lastWords.text }), _jsxs("span", { className: "quote-at num", children: ["said ", formatDuration(now - ms(session.lastWords.at)), " ago"] })] }))), _jsx(AgentMetadata, { session: session, showObservedTokens: showObservedTokens }), _jsx(AgentAction, { session: session })] }));
}
/** Chat text with its **bold** and `code` spans rendered, in the board's own type; no other markdown is interpreted. */
function Prose({ text }) {
    return (_jsx(_Fragment, { children: tokens(text, /(\*\*[^*]+\*\*|`[^`]+`)/).map(({ part, at }) => part.startsWith("**") && part.endsWith("**") ? (_jsx("strong", { children: part.slice(2, -2) }, at)) : part.startsWith("`") && part.endsWith("`") && part.length > 1 ? (_jsx("span", { className: "code", children: part.slice(1, -1) }, at)) : (_jsx("span", { children: part }, at))) }));
}
/** The last few messages each way, newest at the bottom like the chat itself, scrolled there on open. */
function Conversation({ session, now }) {
    const list = useRef(null);
    // Start at the newest message, scrolling only the conversation, never the panel around it.
    useEffect(() => {
        if (list.current) {
            list.current.scrollTop = list.current.scrollHeight;
        }
    }, [session.recent]);
    return (_jsx(ScrollShadow, { ref: list, className: "convo", hideScrollBar: false, children: session.recent.map((m) => (_jsxs("div", { className: `msg msg-${m.role}`, children: [_jsxs("div", { className: "msg-head", children: [m.role === "agent" ? _jsx(ToolIcon, { tool: session.tool, size: 13 }) : null, _jsx("span", { className: "msg-who", children: m.role === "agent" ? "Agent" : "You" }), _jsxs("span", { className: "msg-at num", children: [formatDuration(now - ms(m.at)), " ago"] })] }), _jsx("div", { className: "msg-text", children: _jsx(Prose, { text: m.text }) })] }, `${m.at}-${m.role}`))) }));
}
function AgentMetadata({ session, showObservedTokens, }) {
    const ctx = session.contextPct;
    return (_jsxs("div", { className: "card-meta num", children: [_jsx("span", { children: TOOL_NAME[session.tool] }), _jsx("span", { children: session.folder }), hasText(session.model) && _jsx("span", { children: session.model }), session.costUsd !== null && _jsxs("span", { children: ["$", session.costUsd.toFixed(2)] }), showObservedTokens && session.tokens !== null && (_jsxs("span", { children: [session.tokens.toLocaleString(), " tokens"] })), ctx !== null && (_jsxs(Hint, { content: _jsx(TextTip, { text: "Share of the model's context window in use; near 100% it compacts." }), className: `ctx${ctx >= CONTEXT_WARN_PCT ? " warn" : ""}`, children: [_jsx("span", { className: "ctx-track", children: _jsx("span", { className: "ctx-fill", style: { width: `${Math.min(100, ctx)}%` } }) }), Math.round(ctx), "% context"] }))] }));
}
function AgentAction({ session }) {
    const openUrl = useOpenUrl();
    const sessionActions = useSessionActions();
    const canOpenSession = sessionActions?.canOpen(session.id) === true;
    return canOpenSession ? (_jsxs(Button, { size: "sm", variant: "tertiary", className: "card-action", onPress: () => {
            sessionActions.open(session.id);
        }, children: ["Open session ", _jsx(ArrowUpRight01Icon, { size: 12 })] })) : (hasText(session.url) && (_jsxs(Button, { size: "sm", variant: "tertiary", className: "card-action", onPress: () => {
            openUrl(session.url);
        }, children: ["Open in ", TOOL_NAME[session.tool], " ", _jsx(ArrowUpRight01Icon, { size: 12 })] })));
}
export { LocalCard } from "./LocalCard.js";
//# sourceMappingURL=PanelCards.js.map