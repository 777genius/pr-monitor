import type { Pr, Session } from "../model.js";
import type { Status } from "./derive-types.js";
import type { StatusContext, StatusFacts, StatusValue } from "./status-context.js";
import { runningSpan } from "./span-selection.js";
import { agentOnBranch } from "./tools.js";
import { formatDuration, formatIn, ms } from "./time.js";
import { mergedStatus } from "./status-production.js";
import { queueStatus, ciStatus } from "./status-ci.js";
import { openStatus } from "./status-open.js";

function statusOf(pr: Pr, sessions: Session[], context: StatusContext): StatusValue {
  const { forecast: f, now } = context;
  const facts: StatusFacts = {
    ...context,
    live: runningSpan(pr),
    agentOn: agentOnBranch(sessions, pr.branch, pr.local),
    eta:
      typeof f.landsAt === "number" && f.landsAt !== 0 && !Number.isNaN(f.landsAt)
        ? `live ${formatIn(f.landsAt, now)}`
        : null,
  };
  if (pr.state === "closed") {
    return { kind: "closed", text: "Closed", fact: null, next: null, tone: "muted" };
  }
  if (pr.state === "merged") {
    return mergedStatus(pr, facts);
  }
  if (pr.queue || facts.live?.kind === "queue") {
    return queueStatus(pr, facts);
  }
  return ciStatus(pr, facts) ?? openStatus(pr, facts);
}

export function status(pr: Pr, sessions: Session[], context: StatusContext): Status {
  const st = statusOf(pr, sessions, context);
  const { now } = context;
  const live = runningSpan(pr);
  if (st.kind === "queued") {
    return { ...st, brief: st.text };
  }
  if (st.kind === "checks" && live) {
    return { ...st, brief: `running ${formatDuration(now - ms(live.start))}` };
  }
  // A merged PR still waiting for master's run says why; a running build says which job it is on.
  if (st.kind === "building" || st.kind === "deploying") {
    return { ...st, brief: st.text === "Merged" ? "waiting for master" : st.text };
  }
  return { ...st, brief: st.fact === st.next ? null : st.fact };
}
