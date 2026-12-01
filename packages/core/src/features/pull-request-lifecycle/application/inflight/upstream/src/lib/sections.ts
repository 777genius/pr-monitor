import { lastSpanOf } from "./span-selection.js";
import type { Row, SectionKey, StatusKind, Tone } from "./derive-types.js";
import { formatClock, formatDuration, formatEta, ms } from "./time.js";

export const SECTION_OF: Record<StatusKind, SectionKey> = {
  deploying: "shipping",
  building: "shipping",
  queued: "queue",
  green: "ready",
  checks: "checks",
  failed: "failing",
  ejected: "failing",
  threads: "review",
  working: "working",
  draft: "drafts",
  live: "landed",
  merged: "landed",
  open: "quiet",
  closed: "quiet",
};

export const SECTIONS: Array<{
  key: SectionKey;
  title: string;
  tone: Tone;
  icon: StatusKind;
  history: boolean;
}> = [
  { key: "shipping", title: "Shipping", tone: "ship", icon: "deploying", history: false },
  { key: "queue", title: "Merge queue", tone: "queue", icon: "queued", history: false },
  { key: "ready", title: "Ready, not queued", tone: "ready", icon: "green", history: false },
  { key: "checks", title: "Checks running", tone: "neutral", icon: "checks", history: false },
  { key: "failing", title: "Failing", tone: "danger", icon: "failed", history: false },
  { key: "review", title: "In review", tone: "attention", icon: "threads", history: false },
  { key: "working", title: "Agents working", tone: "neutral", icon: "working", history: false },
  { key: "drafts", title: "Drafts", tone: "muted", icon: "draft", history: false },
  { key: "landed", title: "Shipped", tone: "ship", icon: "live", history: true },
  { key: "quiet", title: "Quiet", tone: "muted", icon: "open", history: true },
];

export const sectionOf = (r: Row): SectionKey => SECTION_OF[r.status.kind];

export const waitStart = (r: Row): number =>
  ms(lastSpanOf(r.pr, ["ready", "checks", "queue"])?.start ?? r.pr.createdAt);

export const SORT: Record<SectionKey, (a: Row, b: Row) => number> = {
  shipping: (a, b) => (a.forecast.landsAt ?? 0) - (b.forecast.landsAt ?? 0),
  queue: (a, b) => (a.pr.queue?.position ?? 99) - (b.pr.queue?.position ?? 99),
  ready: (a, b) => waitStart(a) - waitStart(b),
  checks: (a, b) => (a.forecast.segments[0]?.end ?? 0) - (b.forecast.segments[0]?.end ?? 0),
  failing: (a, b) =>
    Number(a.status.tone !== "danger") - Number(b.status.tone !== "danger") ||
    waitStart(b) - waitStart(a),
  review: (a, b) => b.pr.unresolvedThreads - a.pr.unresolvedThreads,
  working: (a, b) => waitStart(b) - waitStart(a),
  drafts: (a, b) => waitStart(b) - waitStart(a),
  landed: (a, b) => ms(b.pr.mergedAt ?? b.pr.createdAt) - ms(a.pr.mergedAt ?? a.pr.createdAt),
  quiet: (a, b) => ms(b.pr.createdAt) - ms(a.pr.createdAt),
};

export function sectionSummary(key: SectionKey, rows: Row[], now: number): string | null {
  const first = rows[0];
  if (!first) {
    return null;
  }
  if (key === "shipping" || key === "queue") {
    const last = Math.max(...rows.map((r) => r.forecast.landsAt ?? 0));
    return last ? `all live ${formatEta(last, now)}` : null;
  }
  if (key === "ready") {
    return `longest ready for ${formatDuration(now - waitStart(first))}`;
  }
  if (key === "checks") {
    return first.status.next;
  }
  if (key === "failing") {
    const unknown = rows.filter(
      (r) => r.pr.evidenceCoverage !== undefined && r.pr.evidenceCoverage.agents !== "complete",
    ).length;
    const alone = rows.filter(
      (r) =>
        r.status.tone === "danger" &&
        (!r.pr.evidenceCoverage || r.pr.evidenceCoverage.agents === "complete"),
    ).length;
    if (unknown) {
      return [alone ? `${alone} unattended` : null, `${unknown} agent status unknown`]
        .filter(Boolean)
        .join(" · ");
    }
    return alone ? `${alone} nobody is fixing` : "agents on all of them";
  }
  if (key === "review") {
    return `${rows.reduce((n, r) => n + r.pr.unresolvedThreads, 0)} open threads`;
  }
  if (key === "landed") {
    const lives = rows
      .map((r) => lastSpanOf(r.pr, ["deploy"])?.end)
      .filter((e): e is string => Boolean(e));
    return lives.length ? `last deploy ${formatClock(Math.max(...lives.map(ms)))}` : null;
  }
  return null;
}
