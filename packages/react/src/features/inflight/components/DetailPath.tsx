import { inflightSpanKey } from "@pr-monitor/core";
import { failedLanes, type ForecastSegment, type Row } from "../lib/derive.js";
import { MEDIAN_OF, STAGE_INK } from "../lib/stage.js";
import { formatClock, formatDuration, formatEta, ms } from "../lib/time.js";
import { hasNonZeroNumber, hasText } from "../lib/values.js";
import type { Snapshot, Span } from "../model.js";
import { Hint, PrLink } from "./Text.js";
import { TextTip } from "./Tips.js";

interface StageProps {
  span: Span;
  snap: Snapshot;
  now: number;
  longest: number;
}

function StageBar({ span, snap, now, longest }: StageProps) {
  const key = MEDIAN_OF[span.kind];
  const took = (hasText(span.end) ? ms(span.end) : now) - ms(span.start);
  const usual = key ? snap.medians[key] * 1000 : null;
  const color = span.outcome === "failure" ? "var(--danger)" : STAGE_INK[span.kind];
  return (
    <span className="stage-bar">
      <span
        className="stage-fill"
        style={{ width: `${Math.max(2, (took / longest) * 100)}%`, background: color }}
      />
      {hasNonZeroNumber(usual) && (
        <Hint
          content={<TextTip text={`The tick is the usual time: ${formatDuration(usual)}`} />}
          className="stage-usual"
          style={{ left: `${Math.min(100, (usual / longest) * 100)}%` }}
        />
      )}
    </span>
  );
}

function versusUsual(span: Span, snap: Snapshot, now: number): string | null {
  const key = MEDIAN_OF[span.kind];
  if (
    !key ||
    snap.medians[key] <= 0 ||
    span.outcome === "cancelled" ||
    span.outcome === "failure"
  ) {
    return null;
  }
  const diff = (hasText(span.end) ? ms(span.end) : now) - ms(span.start) - snap.medians[key] * 1000;
  if (Math.abs(diff) < 60_000) {
    return "as usual";
  }
  return diff > 0 ? `${formatDuration(diff)} slower` : `${formatDuration(-diff)} faster`;
}

function ForecastStep({ segment: f, now }: { segment: ForecastSegment; now: number }) {
  return (
    <li className="forecast">
      <div className="path-item">
        <span className="path-dot hollow" style={{ borderColor: STAGE_INK[f.kind] }} />
        <span className="path-main">
          <span className="path-line">
            <span className="path-label muted">
              {f.kind === "verify"
                ? "Build"
                : f.kind === "deploy"
                  ? "Live"
                  : f.kind === "queue"
                    ? "Merges"
                    : "Checks finish"}
            </span>
            <span className="path-time num">{formatEta(f.end, now)}</span>
          </span>
        </span>
      </div>
    </li>
  );
}

function StageSummary({ span: s, snap, now }: Omit<StageProps, "longest">) {
  const lanes = failedLanes(s);
  const usual = versusUsual(s, snap, now);
  return (
    <span className="path-sub">
      {s.outcome === "failure" && (
        <span className="tone-danger">failed in {lanes.slice(0, 3).join(", ") || "the run"}</span>
      )}
      {s.outcome === "cancelled" && (
        <span>{s.current === undefined ? "replaced by a newer push" : "cancelled"}</span>
      )}
      {s.outcome === "running" && (
        <span>{s.kind === "ready" ? "checks passed, not in the queue yet" : "running now"}</span>
      )}
      {s.behindPr !== undefined && (
        <span>
          behind <PrLink n={s.behindPr} />
        </span>
      )}
      {hasText(usual) && <span>{usual}</span>}
      {Boolean(s.lanes?.length) && <span className="path-open">view run graph</span>}
    </span>
  );
}

function StageBody({ span: s, snap, now, longest }: StageProps) {
  return (
    <>
      <span
        className="path-dot"
        style={{ background: s.outcome === "failure" ? "var(--danger)" : STAGE_INK[s.kind] }}
      />
      <span className="path-main">
        <span className="path-line">
          <span className={`path-label${s.outcome === "cancelled" ? " muted" : ""}`}>
            {s.label}
          </span>
          <span className="path-time num">
            {formatClock(ms(s.start))} ·{" "}
            {formatDuration((hasText(s.end) ? ms(s.end) : now) - ms(s.start))}
          </span>
        </span>
        <StageBar span={s} snap={snap} now={now} longest={longest} />
        <StageSummary span={s} snap={snap} now={now} />
      </span>
    </>
  );
}

interface PathStepProps extends StageProps {
  pr: number;
  onOpenRun: (pr: number, spanKey: string) => void;
}

function PathStep({ pr, onOpenRun, ...stage }: PathStepProps) {
  const body = <StageBody {...stage} />;
  return (
    <li>
      {hasNonZeroNumber(stage.span.lanes?.length) ? (
        <button
          type="button"
          className="path-item"
          onClick={() => {
            onOpenRun(pr, inflightSpanKey(stage.span));
          }}
        >
          {body}
        </button>
      ) : (
        <div className="path-item">{body}</div>
      )}
    </li>
  );
}

export function DetailPath({
  row,
  snap,
  now,
  onOpenRun,
}: {
  row: Row;
  snap: Snapshot;
  now: number;
  onOpenRun: (pr: number, spanKey: string) => void;
}) {
  const path = row.pr.spans.filter((s) => s.kind !== "local");
  const longest = Math.max(...path.map((s) => (hasText(s.end) ? ms(s.end) : now) - ms(s.start)), 1);
  return (
    <section>
      <h3>Path to production</h3>
      <ol className="path">
        {row.forecast.segments.toReversed().map((f) => (
          <ForecastStep key={`f-${f.kind}`} segment={f} now={now} />
        ))}
        {path.toReversed().map((s) => (
          <PathStep
            key={inflightSpanKey(s)}
            pr={row.pr.number}
            span={s}
            snap={snap}
            now={now}
            longest={longest}
            onOpenRun={onOpenRun}
          />
        ))}
      </ol>
    </section>
  );
}
