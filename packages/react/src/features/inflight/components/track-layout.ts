import type { Forecast, Row } from "../lib/derive.js";
import { formatDuration, ms, type Scale } from "../lib/time.js";
import { hasText } from "../lib/values.js";
import type { Span } from "../model.js";
import { fit, partLabels, projectionParts, queueWait } from "./track-segments.js";

/** For a landed PR: how long the queue held it and how long master took to put it live. */
function shippedNote(row: Row): string | null {
  const { pr } = row;
  const queue = pr.spans.filter((s) => s.kind === "queue" && s.outcome === "success").at(-1);
  const deploy = pr.spans.filter((s) => s.kind === "deploy" && s.outcome === "success").at(-1);
  const parts = [
    hasText(queue?.end) ? `queue ${formatDuration(ms(queue.end) - ms(queue.start))}` : null,
    hasText(deploy?.end) && hasText(pr.mergedAt)
      ? `live ${formatDuration(ms(deploy.end) - ms(pr.mergedAt))} after merge`
      : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

function extent(row: Row, now: number): [number, number] {
  const { pr } = row;
  const starts = [ms(pr.createdAt), ...pr.spans.map((s) => ms(s.start))];
  const ends = pr.spans.map((s) => (hasText(s.end) ? ms(s.end) : now));
  const end = pr.state === "open" ? now : Math.max(...ends, ms(pr.mergedAt ?? pr.createdAt));
  return [Math.min(...starts), end];
}

function stageContinuation(
  stages: Span[],
  forecast: Forecast,
  wait: ReturnType<typeof queueWait>,
  now: number,
) {
  const live = stages.find(
    (s) =>
      s.current !== false && !hasText(s.end) && (s.outcome === "running" || s.outcome === "queued"),
  );
  const first = forecast.segments[0];
  const restEnd = first && first.end > now ? first.end : null;
  const liveContinues = live !== undefined && restEnd !== null && first?.kind === live.kind;
  const waitContinues = wait !== null && restEnd !== null && first?.kind === "queue";
  return { live, first, restEnd, liveContinues, waitContinues };
}

function trackProgress(row: Row, scale: Scale, now: number) {
  const stages = row.pr.spans.filter((s) => s.kind !== "local");
  const wait = queueWait(row.pr, now);
  const continuation = stageContinuation(stages, row.forecast, wait, now);
  const { first, restEnd, liveContinues, waitContinues } = continuation;
  const restWidth = restEnd !== null ? scale.x(restEnd) - scale.x(now) : 0;
  // Only a split forecast needs the remaining part named; a lone part is the "live in" label.
  const restLabel =
    first && restEnd !== null && projectionParts(row.forecast.segments).length > 1
      ? fit(partLabels(first, true), restWidth - 12)
      : null;
  const waitDone = wait ? scale.x(now) - scale.x(wait.start) : 0;
  const projFrom = liveContinues || waitContinues ? (restEnd ?? now) : now;
  return { ...continuation, stages, wait, restWidth, restLabel, waitDone, projFrom };
}

export function trackLayout(row: Row, scale: Scale, now: number) {
  const { pr, forecast } = row;
  const [start, end] = extent(row, now);
  const projEnd = forecast.segments.at(-1)?.end ?? null;
  const shipped = pr.state === "merged" && !forecast.segments.length ? shippedNote(row) : null;
  const tailEnd = projEnd ?? (pr.state === "open" ? now : null);
  return { ...trackProgress(row, scale, now), start, end, projEnd, shipped, tailEnd };
}

export interface TrackViewProps {
  row: Row;
  scale: Scale;
  now: number;
  layout: ReturnType<typeof trackLayout>;
}
