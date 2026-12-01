import { hasNonZeroNumber, hasText } from "../lib/values.js";
import type { ReactNode } from "react";
import { buildFlow, type FlowNode } from "../lib/flow.js";
import { formatDuration } from "../lib/time.js";
import type { Snapshot, Span } from "../model.js";

const PROGRESS_SHOWN = 6;
const DONE_SHOWN = 3;
const usual = (n: FlowNode) =>
  n.usual !== null ? `usually ${formatDuration(n.usual * 1000)}` : "";

/** One job group in a progress list: its name, and its time against its usual where that means something. */
function progressLine(node: FlowNode, right: string, tone?: string): ReactNode {
  return (
    <div key={node.id} className="tip-job">
      <span className={`tip-job-name${hasText(tone) ? ` ${tone}` : ""}`}>{node.label}</span>
      <span className="num tip-job-time tip-dim">{right}</span>
    </div>
  );
}

const capped = (lines: ReactNode[], total: number): ReactNode[] =>
  total > lines.length
    ? [
        ...lines,
        <div key="more" className="tip-more">
          {total - lines.length} more
        </div>,
      ]
    : lines;

function progressGroups(nodes: FlowNode[], now: number) {
  const by = (statuses: string[]) => {
    const wanted = new Set(statuses);
    return nodes.filter((node) => wanted.has(node.status));
  };
  return {
    running: by(["running", "queued"]).toSorted((a, b) => (a.start ?? now) - (b.start ?? now)),
    next: by(["pending"]).toSorted((a, b) => a.layer - b.layer),
    failed: by(["failure"]),
    done: by(["success", "cancelled"]).toSorted(
      (a, b) => (b.end ?? 0) - (b.start ?? 0) - ((a.end ?? 0) - (a.start ?? 0)),
    ),
  };
}

/**
 * Where a run stands, group by group, the same in every tooltip that shows progress: what is running against its
 * usual time, what comes next, what failed, and the slowest of what is done.
 */
export function runProgressSections(
  span: Span,
  snap: Snapshot,
  now: number,
): Array<{ title: string; body: ReactNode }> {
  const flow = buildFlow(span, snap.workflow, snap.jobDurations, now);
  const { running, next, failed, done } = progressGroups(flow.nodes, now);
  const sections: Array<{ title: string; body: ReactNode }> = [];
  if (failed.length) {
    sections.push({
      title: `Failed (${failed.length})`,
      body: failed.map((n) => progressLine(n, "failed", "tone-danger")),
    });
  }
  if (running.length) {
    sections.push({
      title: `Running (${running.length})`,
      body: capped(
        running.slice(0, PROGRESS_SHOWN).map((n) => {
          const took = now - (n.start ?? now);
          const slow = n.usual !== null && took > n.usual * 1000;
          return progressLine(
            n,
            `${formatDuration(took)}${n.usual !== null ? `, ${usual(n)}` : ""}`,
            slow ? "tone-attention" : undefined,
          );
        }),
        running.length,
      ),
    });
  }
  if (next.length) {
    sections.push({
      title: `Next (${next.length})`,
      body: capped(
        next.slice(0, PROGRESS_SHOWN).map((n) => progressLine(n, usual(n))),
        next.length,
      ),
    });
  }
  if (done.length) {
    sections.push({
      title: `Done (${done.length})`,
      body: capped(
        done
          .slice(0, DONE_SHOWN)
          .map((n) =>
            progressLine(
              n,
              hasNonZeroNumber(n.end) && hasNonZeroNumber(n.start)
                ? formatDuration(n.end - n.start)
                : "done",
            ),
          ),
        done.length,
      ),
    });
  }
  return sections;
}
