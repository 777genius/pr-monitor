import type { ReactNode } from "react";
import type { FlowNode } from "../lib/flow.js";
import { OUTCOME_LABEL, STAGE_INK } from "../lib/stage.js";
import { formatClock, formatDuration, ms } from "../lib/time.js";
import { hasNonZeroNumber, hasText } from "../lib/values.js";
import type { Lane, Snapshot, Span } from "../model.js";
import { LOCAL_MARK_LEAD } from "./MarkerTip.js";
import { Tip } from "./Tip.js";
import { runProgressSections } from "./run-progress.js";
import { spanStatistics } from "../lib/span-statistics.js";

const MAX_LIST = 8;

function LaneRows({ lanes, now }: { lanes: Lane[]; now: number }): ReactNode[] {
  const ranked = [...lanes]
    .map((l) => ({ ...l, dur: (hasText(l.end) ? ms(l.end) : now) - ms(l.start) }))
    .toSorted(
      (a, b) => Number(b.outcome === "failure") - Number(a.outcome === "failure") || b.dur - a.dur,
    );
  const longest = Math.max(...ranked.map((l) => l.dur), 1);
  const rows = ranked.slice(0, MAX_LIST).map((l) => (
    <div key={l.name} className="tip-lane">
      <span className={`tip-lane-name${l.outcome === "failure" ? " tone-danger" : ""}`}>
        {l.name}
      </span>
      <span className="tip-lane-track">
        <span
          className={`tip-lane-bar o-${l.outcome}`}
          style={{ width: `${Math.max(4, (l.dur / longest) * 100)}%` }}
        />
      </span>
      <span className="tip-lane-dur num">{formatDuration(l.dur)}</span>
    </div>
  ));
  if (ranked.length > MAX_LIST) {
    rows.push(
      <div key="more" className="tip-more">
        {ranked.length - MAX_LIST} more jobs
      </div>,
    );
  }
  return rows;
}

function spanFacts(span: Span, snap: Snapshot, now: number): Array<[string, ReactNode]> {
  const end = hasText(span.end) ? ms(span.end) : now;
  const statistics = spanStatistics(span, snap);
  const facts: Array<[string, ReactNode]> = [
    ["When", `${formatClock(ms(span.start))} to ${hasText(span.end) ? formatClock(end) : "now"}`],
    ["Took", formatDuration(end - ms(span.start))],
  ];
  if (statistics.median > 0) {
    facts.push([
      "Usually",
      `${formatDuration(statistics.median * 1000)}, slow is ${formatDuration(statistics.p90 * 1000)}`,
    ]);
  }
  if (span.behindPr !== undefined) {
    facts.push(["Built on", `#${span.behindPr}'s queue entry`]);
  }
  return facts;
}

export function SpanTip({ span, snap, now }: { span: Span; snap: Snapshot; now: number }) {
  const facts = spanFacts(span, snap, now);
  const failed = span.outcome === "failure";
  return (
    <Tip
      mark={
        span.kind === "local"
          ? { kind: "local", failed }
          : { kind: "stage", stage: span.kind, outcome: span.outcome }
      }
      title={span.label}
      tone={failed ? "var(--danger)" : STAGE_INK[span.kind]}
      state={OUTCOME_LABEL[span.outcome]}
      lead={
        span.kind === "local"
          ? LOCAL_MARK_LEAD[span.label.startsWith("commit") ? "commit" : "gate"]
          : undefined
      }
      facts={facts}
      // A run in progress lists done, running and next, like every other progress tooltip; a finished one, its slowest jobs.
      listTitle={
        !hasText(span.end)
          ? undefined
          : hasNonZeroNumber(span.lanes?.length)
            ? failed
              ? "Failed and slowest jobs"
              : "Slowest jobs"
            : undefined
      }
      list={
        !hasText(span.end)
          ? undefined
          : hasNonZeroNumber(span.lanes?.length)
            ? LaneRows({ lanes: span.lanes, now })
            : undefined
      }
      sections={
        !hasText(span.end) && hasNonZeroNumber(span.lanes?.length)
          ? runProgressSections(span, snap, now)
          : undefined
      }
      wide={Boolean(span.lanes?.length)}
      hint={hasNonZeroNumber(span.lanes?.length) ? "Click to open the run graph" : undefined}
    />
  );
}

export function NodeTip({
  node,
  upstreamFailed,
  now,
}: {
  node: FlowNode;
  upstreamFailed: string[];
  now: number;
}) {
  const usual = node.usual !== null ? node.usual * 1000 : null;
  const facts: Array<[string, ReactNode]> = [];
  if (node.start !== null) {
    facts.push([
      "When",
      `${formatClock(node.start)} to ${hasNonZeroNumber(node.end) ? formatClock(node.end) : "now"}`,
    ]);
    facts.push(["Took", formatDuration((node.end ?? now) - node.start)]);
  }
  if (hasNonZeroNumber(usual)) {
    facts.push(["Typically", formatDuration(usual)]);
  }
  if (node.critical) {
    facts.push(["Pace", "on the longest chain: this run could not finish before it"]);
  }
  const blamed =
    node.status === "failure" &&
    upstreamFailed.length > 0 &&
    node.failed.every((j) => j.name === node.label);
  if (blamed) {
    facts.push(["Why", `failed because ${upstreamFailed.join(", ")} failed`]);
  }
  return (
    <Tip
      title={node.label}
      tone={node.status === "failure" ? "var(--danger)" : undefined}
      state={node.status === "pending" ? "not started" : node.status}
      facts={facts}
      listTitle={node.jobs.length > 1 ? "Jobs" : undefined}
      list={node.jobs.length > 1 ? LaneRows({ lanes: node.jobs, now }) : undefined}
      hint={
        node.jobs.length ? "Click to open the job log" : "Starts when the jobs before it finish"
      }
    />
  );
}
