import { hasText } from "../lib/values.js";
import { Button, ScrollShadow } from "@heroui/react";
import { ArrowUpRight01Icon } from "@theexperiencecompany/gaia-icons/solid-rounded";
import { useEffect, useRef } from "react";
import { formatDuration, ms } from "../lib/time.js";
import { useOpenUrl, useSessionActions } from "../lib/context.js";
import { TOOL_NAME, workingOn } from "../lib/tools.js";
import type { Session } from "../model.js";
import { ToolIcon } from "./icons.js";
import { tokens } from "../lib/text.js";
import { Hint, Truncate } from "./Text.js";
import { TextTip } from "./Tips.js";

/** Above this share of its context window an agent is close to compacting and losing detail. */
const CONTEXT_WARN_PCT = 80;

function agentState(s: Session, branch: string, now: number): { text: string; tone: string } {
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
export function AgentCard({
  session,
  branch,
  now,
  showObservedTokens,
}: {
  session: Session;
  branch: string;
  now: number;
  showObservedTokens: boolean;
}) {
  const state = agentState(session, branch, now);
  return (
    <div className="card">
      <div className="card-head">
        <ToolIcon tool={session.tool} size={20} />
        <Truncate text={session.title} className="card-title" />
        <span className={`pill tone-${state.tone}`}>
          {state.tone === "live" && <span className="pulse" />}
          {state.text}
        </span>
      </div>
      {session.recent.length > 0 ? (
        <Conversation session={session} now={now} />
      ) : (
        session.lastWords && (
          <Hint content={<TextTip text={session.lastWords.text} />} className="quote">
            <span className="quote-text">{session.lastWords.text}</span>
            <span className="quote-at num">
              said {formatDuration(now - ms(session.lastWords.at))} ago
            </span>
          </Hint>
        )
      )}
      <AgentMetadata session={session} showObservedTokens={showObservedTokens} />
      <AgentAction session={session} />
    </div>
  );
}

/** Chat text with its **bold** and `code` spans rendered, in the board's own type; no other markdown is interpreted. */
function Prose({ text }: { text: string }) {
  return (
    <>
      {tokens(text, /(\*\*[^*]+\*\*|`[^`]+`)/).map(({ part, at }) =>
        part.startsWith("**") && part.endsWith("**") ? (
          <strong key={at}>{part.slice(2, -2)}</strong>
        ) : part.startsWith("`") && part.endsWith("`") && part.length > 1 ? (
          <span key={at} className="code">
            {part.slice(1, -1)}
          </span>
        ) : (
          <span key={at}>{part}</span>
        ),
      )}
    </>
  );
}

/** The last few messages each way, newest at the bottom like the chat itself, scrolled there on open. */
function Conversation({ session, now }: { session: Session; now: number }) {
  const list = useRef<HTMLDivElement>(null);
  // Start at the newest message, scrolling only the conversation, never the panel around it.
  useEffect(() => {
    if (list.current) {
      list.current.scrollTop = list.current.scrollHeight;
    }
  }, [session.recent]);
  return (
    <ScrollShadow ref={list} className="convo" hideScrollBar={false}>
      {session.recent.map((m) => (
        <div key={`${m.at}-${m.role}`} className={`msg msg-${m.role}`}>
          <div className="msg-head">
            {m.role === "agent" ? <ToolIcon tool={session.tool} size={13} /> : null}
            <span className="msg-who">{m.role === "agent" ? "Agent" : "You"}</span>
            <span className="msg-at num">{formatDuration(now - ms(m.at))} ago</span>
          </div>
          <div className="msg-text">
            <Prose text={m.text} />
          </div>
        </div>
      ))}
    </ScrollShadow>
  );
}

function AgentMetadata({
  session,
  showObservedTokens,
}: {
  session: Session;
  showObservedTokens: boolean;
}) {
  const ctx = session.contextPct;
  return (
    <div className="card-meta num">
      <span>{TOOL_NAME[session.tool]}</span>
      <span>{session.folder}</span>
      {hasText(session.model) && <span>{session.model}</span>}
      {session.costUsd !== null && <span>${session.costUsd.toFixed(2)}</span>}
      {showObservedTokens && session.tokens !== null && (
        <span>{session.tokens.toLocaleString()} tokens</span>
      )}
      {ctx !== null && (
        <Hint
          content={
            <TextTip text="Share of the model's context window in use; near 100% it compacts." />
          }
          className={`ctx${ctx >= CONTEXT_WARN_PCT ? " warn" : ""}`}
        >
          <span className="ctx-track">
            <span className="ctx-fill" style={{ width: `${Math.min(100, ctx)}%` }} />
          </span>
          {Math.round(ctx)}% context
        </Hint>
      )}
    </div>
  );
}

function AgentAction({ session }: { session: Session }) {
  const openUrl = useOpenUrl();
  const sessionActions = useSessionActions();
  const canOpenSession = sessionActions?.canOpen(session.id) === true;
  return canOpenSession ? (
    <Button
      size="sm"
      variant="tertiary"
      className="card-action"
      onPress={() => {
        sessionActions.open(session.id);
      }}
    >
      Open session <ArrowUpRight01Icon size={12} />
    </Button>
  ) : (
    hasText(session.url) && (
      <Button
        size="sm"
        variant="tertiary"
        className="card-action"
        onPress={() => {
          openUrl(session.url!);
        }}
      >
        Open in {TOOL_NAME[session.tool]} <ArrowUpRight01Icon size={12} />
      </Button>
    )
  );
}

export { LocalCard } from "./LocalCard.js";
