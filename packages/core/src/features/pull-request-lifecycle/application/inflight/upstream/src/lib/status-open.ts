import { hasText } from "./text.js";
import type { Pr } from "../model.js";
import type { StatusFacts, StatusValue } from "./status-context.js";
import { lastSpanOf } from "./span-selection.js";
import { formatDuration, ms } from "./time.js";

function readyStatus(pr: Pr, context: StatusFacts): StatusValue {
  const { now, parent } = context;
  const since = (iso: string) => formatDuration(now - ms(iso));

  const ready = lastSpanOf(pr, ["ready"]);
  const wait = ready ? since(ready.start) : null;
  // Nothing is waiting here but a person: the checks passed and the PR sits outside the queue.
  const blocked = parent?.state === "open";
  return {
    kind: "green",
    text: "Ready",
    fact: hasText(wait) ? `ready for ${wait}` : null,
    next: blocked ? `lands with #${parent.number}'s stack` : "add to the queue",
    tone: "ready",
  };
}

export function openStatus(pr: Pr, context: StatusFacts): StatusValue {
  const { agentOn, now } = context;
  const since = (iso: string) => formatDuration(now - ms(iso));
  if (pr.needsYou.includes("ready-to-merge")) {
    return readyStatus(pr, context);
  }
  if (pr.needsYou.includes("review-threads")) {
    const n = pr.unresolvedThreads;
    return {
      kind: "threads",
      text: "In review",
      fact: `${n} open ${n === 1 ? "thread" : "threads"}`,
      next: "resolve threads",
      tone: "attention",
    };
  }
  if (pr.isDraft) {
    return {
      kind: "draft",
      text: "Draft",
      fact: agentOn ? "agent working" : `idle ${since(pr.markers.at(-1)?.at ?? pr.createdAt)}`,
      next: null,
      tone: "muted",
    };
  }
  if (agentOn) {
    return {
      kind: "working",
      text: "Agent working",
      fact: "no CI yet",
      next: "agent working",
      tone: "neutral",
    };
  }
  if (pr.evidenceCoverage?.checks === "unavailable" || pr.evidenceCoverage?.checks === "partial") {
    return {
      kind: "open",
      text: "Open",
      fact:
        pr.evidenceCoverage.checks === "partial"
          ? "CI evidence partial"
          : "CI evidence unavailable",
      next: null,
      tone: "muted",
    };
  }
  return {
    kind: "open",
    text: "Open",
    fact: `idle ${since(pr.markers.at(-1)?.at ?? pr.createdAt)}`,
    next: null,
    tone: "muted",
  };
}
