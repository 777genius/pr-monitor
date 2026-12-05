import type { CSSProperties } from "react";
import type { ForecastSegment } from "../lib/derive.js";
import { failedLanes } from "../lib/derive.js";
import { STAGE_FILL, STAGE_INK, STAGE_LABEL } from "../lib/stage.js";
import { formatDuration, ms, type Scale } from "../lib/time.js";
import { hasText } from "../lib/values.js";
import type { Pr, Span } from "../model.js";

const LABEL_CHAR_PX = 6.8;
const LABEL_PAD_PX = 20;

const SHIPPING = new Set(["verify", "deploy"]);

/** Master's build and the deploy after it are one wait to the eye, "until live": draw them as one part. */
export function projectionParts(segments: ForecastSegment[]): ForecastSegment[] {
  const out: ForecastSegment[] = [];
  // A stage already past its estimate has no time left to draw, but it is still running slow: the next part says so.
  let slowCarry = false;
  for (const f of segments) {
    if (f.end <= f.start) {
      slowCarry ||= f.overdue;
      continue;
    }
    const part = { ...f, overdue: f.overdue || slowCarry };
    slowCarry = false;
    const last = out.at(-1);
    if (last && SHIPPING.has(last.kind) && SHIPPING.has(part.kind)) {
      out[out.length - 1] = {
        ...last,
        kind: "deploy",
        end: part.end,
        overdue: last.overdue || part.overdue,
      };
    } else {
      out.push(part);
    }
  }
  return out;
}

/** What the end of each dashed part is: the first part counts from now, the later ones from where the previous ends. */
/**
 * What each dashed part is. The first counts from now ("merges in 8m"); a later one names the work it is, with its
 * length ("build + deploy 25m"), so the parts add up to the "live in" time after them instead of reading as a second
 * live time.
 */
const PART_NAME: Partial<Record<ForecastSegment["kind"], { now: string; later: string }>> = {
  checks: { now: "done in", later: "checks" },
  queue: { now: "merges in", later: "queue" },
  deploy: { now: "live in", later: "build + deploy" },
};

export function partLabels(f: ForecastSegment, first: boolean): string[] {
  const dur = formatDuration(f.end - f.start);
  const name = PART_NAME[f.kind];
  if (!name) {
    return [dur];
  }
  return first ? [`${name.now} ${dur}`, dur] : [`${name.later} ${dur}`, `+${dur}`];
}

/** An entry in the merge queue with no run building it: from when it joined, or its last green queue run, to now. */
export function queueWait(pr: Pr, now: number): { start: number; labels: string[] } | null {
  if (!pr.queue || pr.spans.some((s) => s.kind === "queue" && s.end === null)) {
    return null;
  }
  const joined = pr.markers.findLast((m) => m.kind === "enqueued");
  const lastRun = pr.spans.findLast((s) => s.kind === "queue" && s.end !== null);
  const start = Math.max(
    joined ? ms(joined.at) : 0,
    lastRun?.outcome === "success" && hasText(lastRun.end) ? ms(lastRun.end) : 0,
  );
  if (!start || start >= now) {
    return null;
  }
  const dur = formatDuration(now - start);
  const waitLabels =
    pr.queue.state === "QUEUED"
      ? [`waiting for a build slot · ${dur}`, `waiting · ${dur}`, dur]
      : [`built green, waiting to merge · ${dur}`, `waiting · ${dur}`, dur];
  return { start, labels: waitLabels };
}

/** The width a label takes, the same measure fit() uses. */
export const labelRoom = (label: string | null): number =>
  hasText(label) ? label.length * LABEL_CHAR_PX + LABEL_PAD_PX : 0;

/** The longest label that fits the segment, or none. */
export function fit(candidates: string[], width: number): string | null {
  return candidates.find((c) => c.length * LABEL_CHAR_PX + LABEL_PAD_PX <= width) ?? null;
}

export function labels(s: Span, now: number): string[] {
  const dur = formatDuration((hasText(s.end) ? ms(s.end) : now) - ms(s.start));
  const name = STAGE_LABEL[s.kind];
  if (s.outcome === "failure") {
    const lane = failedLanes(s)[0];
    return [
      ...(hasText(lane) ? [`${lane} failed · ${dur}`, lane] : []),
      `failed · ${dur}`,
      "failed",
    ];
  }
  if (s.outcome === "cancelled") {
    return s.current === undefined
      ? ["replaced by a newer push", "replaced", ""]
      : ["cancelled", ""];
  }
  if (s.kind === "checks" && s.outcome === "success") {
    return [`Checks passed ${dur}`, `passed ${dur}`, dur];
  }
  // A running stage's length is time spent so far; the dashes after it are the time still to go.
  if (!hasText(s.end)) {
    return [`${name} · ${dur} so far`, `${dur} so far`, dur];
  }
  if (s.behindPr !== undefined) {
    return [`${name} behind #${s.behindPr} · ${dur}`, `${name} ${dur}`, dur];
  }
  return [`${name} ${dur}`, dur];
}

export function spanStyle(
  span: Span,
  scale: Scale,
  now: number,
): CSSProperties & { width: number } {
  const left = scale.x(ms(span.start));
  const right = scale.x(hasText(span.end) ? ms(span.end) : now);
  const failed = span.outcome === "failure";
  return {
    left,
    width: Math.max(3, right - left),
    backgroundColor: failed ? "var(--stage-failure)" : STAGE_FILL[span.kind],
    color: failed ? "var(--danger)" : STAGE_INK[span.kind],
  };
}
