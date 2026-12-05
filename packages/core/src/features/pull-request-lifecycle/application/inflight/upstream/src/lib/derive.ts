import type { Pr, Session, Snapshot } from "../model.js";
import type { Row, StackInfo } from "./derive-types.js";
import { forecast, applyQueueOrder } from "./forecast.js";
import { status } from "./status.js";
import { isHistory } from "./groups.js";
import { runningSpan } from "./span-selection.js";
import { buildFlow, progressOf } from "./flow.js";
import { leadSession } from "./tools.js";
import { ms } from "./time.js";

export const STACK_HUES = [192, 316, 28, 160, 262];

export function stacks(prs: Pr[]): Map<number, StackInfo> {
  const byNumber = new Map(prs.map((p) => [p.number, p]));
  const rootOf = (p: Pr): [number, number] => {
    let depth = 0;
    let cur = p;
    while (cur.stackParent !== null && byNumber.has(cur.stackParent)) {
      cur = byNumber.get(cur.stackParent)!;
      depth += 1;
    }
    return [cur.number, depth];
  };
  const members = new Map<number, Array<[number, number]>>();
  for (const p of prs) {
    if (p.stackParent === null && p.stackChildren.length === 0) {
      continue;
    }
    const [root, depth] = rootOf(p);
    const list = members.get(root) ?? [];
    list.push([p.number, depth]);
    members.set(root, list);
  }
  const out = new Map<number, StackInfo>();
  [...members.keys()]
    .toSorted((a, b) => a - b)
    .forEach((root, i) => {
      const list = members.get(root)!;
      for (const [n, depth] of list) {
        out.set(n, {
          root,
          index: i + 1,
          hue: STACK_HUES[i % STACK_HUES.length]!,
          depth,
          size: list.length,
        });
      }
    });
  return out;
}

export function buildRows(snap: Snapshot, now: number): Row[] {
  const sessionsById = new Map(snap.sessions.map((s) => [s.id, s]));
  const prsByNumber = new Map(snap.prs.map((p) => [p.number, p]));
  const stackOf = stacks(snap.prs);
  const rows: Row[] = snap.prs.map((pr) => {
    const sessions = pr.sessionIds
      .map((id) => sessionsById.get(id))
      .filter((s): s is Session => Boolean(s));
    const live = runningSpan(pr);
    return {
      pr,
      sessions,
      lead: leadSession(sessions, pr.branch),
      forecast: forecast(pr, now, snap),
      status: { kind: "open", text: "", fact: null, next: null, brief: null, tone: "muted" },
      stack: stackOf.get(pr.number) ?? null,
      ejections: pr.markers.filter((m) => m.kind === "ejected").length,
      failedRuns: pr.spans.filter(
        (s) => (s.kind === "checks" || s.kind === "queue") && s.outcome === "failure",
      ).length,
      progress:
        live !== undefined && (live.lanes?.length ?? 0) > 0
          ? progressOf(buildFlow(live, snap.workflow, snap.jobDurations, now))
          : null,
      queueAhead: null,
    };
  });
  applyQueueOrder(rows, now, snap);
  for (const r of rows) {
    const parent = r.pr.stackParent === null ? undefined : prsByNumber.get(r.pr.stackParent);
    r.status = status(r.pr, r.sessions, { forecast: r.forecast, now, parent, ahead: r.queueAhead });
  }
  return rows;
}

export const FIT_MIN_PAST = 60 * 60_000;

export const FIT_MIN_FUTURE = 20 * 60_000;

export const FIT_MAX_PAST = 12 * 60 * 60_000;

export const FIT_MARGIN = 0.02;

export function fitWindow(rows: Row[], now: number): { from: number; to: number } {
  const active = rows.filter((r) => !isHistory(r));
  const starts = active.map((r) =>
    Math.min(ms(r.pr.createdAt), ...r.pr.spans.map((s) => ms(s.start))),
  );
  const ends = active.flatMap((r) => r.forecast.segments.map((s) => s.end));
  const from = Math.max(now - FIT_MAX_PAST, Math.min(now - FIT_MIN_PAST, ...starts));
  const to = Math.max(now + FIT_MIN_FUTURE, ...ends);
  const pad = (to - from) * FIT_MARGIN;
  return { from: from - pad, to: to + pad };
}

export type {
  Tone,
  StatusKind,
  Status,
  ForecastSegment,
  Forecast,
  StackInfo,
  Row,
  SectionKey,
  Group,
  GroupBy,
  OrderBy,
  SummaryPr,
  Summary,
  Deploy,
} from "./derive-types.js";
export { runningSpan, lastSpanOf, shortJob, failedLanes } from "./span-selection.js";
export { forecast } from "./forecast.js";
export { status } from "./status.js";
export { GROUP_LABEL, ORDER_LABEL, groupRows } from "./groups.js";
export { summarize, deploys } from "./summary.js";

export type { StatusContext } from "./status-context.js";
