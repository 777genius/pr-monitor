import {
  AlertCircleIcon,
  CheckmarkCircle02Icon,
} from "@theexperiencecompany/gaia-icons/solid-rounded";
import type { ReactNode } from "react";
import { formatClock, formatDuration, ms } from "../lib/time.js";
import { TOOL_NAME } from "../lib/tools.js";
import { hasText } from "../lib/values.js";
import type { Marker, Pr, Session } from "../model.js";
import { Tip } from "./Tip.js";

/** Local marks that say what an agent did with the branch. */
const AGENT_MARKS = new Set<Marker["kind"]>(["commit", "push", "gate"]);
/** A message or a mark this close to a stretch of work belongs to it. */
const BURST_SLACK_MS = 60_000;
const SAID_CHARS = 160;
const SAID_SHOWN = 3;

type ActivityRun = { m: Marker; count: number; last: string; ok: boolean };

function activityRuns(markers: Marker[], within: (at: string) => boolean): ActivityRun[] {
  // The same check run several times in a row reads as one line with a count and its time range.
  const did = markers
    .filter((m) => AGENT_MARKS.has(m.kind) && within(m.at))
    .reduce<Array<{ m: Marker; count: number; last: string; ok: boolean }>>((runs, m) => {
      const prev = runs.at(-1);
      if (prev && prev.m.label === m.label && prev.m.kind === m.kind) {
        prev.count += 1;
        prev.last = m.at;
        prev.ok &&= m.ok;
      } else {
        runs.push({ m, count: 1, last: m.at, ok: m.ok });
      }
      return runs;
    }, []);
  return did;
}

function activityFacts(session: Session): Array<[string, ReactNode]> {
  const facts: Array<[string, ReactNode]> = [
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

function activitySections(
  did: ActivityRun[],
  said: Session["recent"],
): Array<{ title: string; body: ReactNode }> {
  const sections: Array<{ title: string; body: ReactNode }> = [];
  if (did.length) {
    sections.push({
      title: "What it did",
      body: did.map(({ m, count, last, ok }) => (
        <div key={m.at + m.kind} className="tip-did">
          {ok ? (
            <CheckmarkCircle02Icon size={13} className="tone-live" />
          ) : (
            <AlertCircleIcon size={13} className="tone-danger" />
          )}
          <span className="truncate">
            {m.label}
            {count > 1 && <span className="tip-dim num"> × {count}</span>}
          </span>
          <span className="num tip-dim">
            {count > 1
              ? `${formatClock(ms(m.at))} to ${formatClock(ms(last))}`
              : formatClock(ms(m.at))}
          </span>
        </div>
      )),
    });
  }
  if (said.length) {
    sections.push({
      title: "What was said",
      body: said.map((m) => (
        <div key={m.at} className="tip-said">
          <span className="tip-dim num">
            {m.role === "user" ? "You" : "Agent"} · {formatClock(ms(m.at))}
          </span>
          <span className="tip-said-text">
            {m.text.slice(0, SAID_CHARS)}
            {m.text.length > SAID_CHARS ? "…" : ""}
          </span>
        </div>
      )),
    });
  }
  return sections;
}

/** One stretch of an agent's work on the branch: who, when, what it did, and what it said meanwhile. */
export function ActivityTip({
  session,
  burst,
  pr,
}: {
  session: Session;
  burst: [string, string];
  pr: Pr;
}) {
  const from = ms(burst[0]);
  const to = ms(burst[1]);
  const within = (at: string) => ms(at) >= from - BURST_SLACK_MS && ms(at) <= to + BURST_SLACK_MS;
  const did = activityRuns(pr.markers, within);
  const said = session.recent.filter((m) => within(m.at)).slice(-SAID_SHOWN);
  const now =
    session.state === "running" && session.branch === pr.branch && burst[1] === session.end;
  const facts = activityFacts(session);
  const sections = activitySections(did, said);
  return (
    <Tip
      mark={{ kind: "activity" }}
      title={session.title}
      state={
        now
          ? "working now"
          : session.state === "running"
            ? "on another branch now"
            : session.state === "unknown"
              ? "live state unknown"
              : "idle now"
      }
      lead={
        now
          ? `Working on this branch now, for ${formatDuration(to - from)} so far, since ${formatClock(from)}.`
          : `Worked on this branch for ${formatDuration(to - from)}, from ${formatClock(from)} to ${formatClock(to)}.`
      }
      facts={facts}
      sections={sections}
      hint="Click the row for the whole conversation"
    />
  );
}
