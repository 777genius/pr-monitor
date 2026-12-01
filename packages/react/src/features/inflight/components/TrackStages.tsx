import type { CSSProperties, MouseEvent } from "react";
import { inflightSpanKey } from "@pr-monitor/core";
import { useSnapshot } from "../lib/context.js";
import { STAGE_INK } from "../lib/stage.js";
import { hasText } from "../lib/values.js";
import type { Span } from "../model.js";
import { Hint } from "./Text.js";
import { ProgressPill } from "./ProgressPill.js";
import { StatusTip } from "./RowTips.js";
import { ForecastTip, SpanTip } from "./Tips.js";
import type { TrackViewProps } from "./track-layout.js";
import { fit, labelRoom, labels, spanStyle } from "./track-segments.js";

export function TrackStage({
  span: s,
  row,
  scale,
  now,
  layout,
  onOpenRun,
}: TrackViewProps & {
  span: Span;
  onOpenRun: (pr: number, spanKey: string) => void;
}) {
  const { pr, forecast } = row;
  const snap = useSnapshot();
  const { live, liveContinues, restWidth, restLabel } = layout;
  const style = spanStyle(s, scale, now);
  const pill = s === live && liveContinues;
  // In a pill the elapsed label may use the whole pill, less the room its remaining-time label takes at the end.
  const label = fit(
    labels(s, now),
    pill ? style.width + restWidth - labelRoom(restLabel) : style.width,
  );
  const openable = Boolean(s.lanes?.length);
  return (
    <Hint
      content={
        pill ? (
          <ForecastTip forecast={forecast} pr={pr} snap={snap} now={now} />
        ) : (
          <SpanTip span={s} snap={snap} now={now} />
        )
      }
      className={`seg seg-${s.outcome}${pill ? " seg-pill" : ""}${openable ? " openable" : ""}${!hasText(s.end) && forecast.overdueBy ? " running-long" : ""}`}
      style={
        pill
          ? ({
              ...style,
              width: style.width + restWidth,
              "--pill-fill": style.backgroundColor,
              backgroundColor: "transparent",
            } as CSSProperties)
          : style
      }
      onClick={
        openable
          ? (e: MouseEvent<HTMLDivElement>) => {
              e.stopPropagation();
              onOpenRun(pr.number, inflightSpanKey(s));
            }
          : undefined
      }
    >
      {pill ? (
        <ProgressPill doneWidth={style.width} doneLabel={label} restLabel={restLabel} />
      ) : (
        hasText(label) && <span className="seg-label num">{label}</span>
      )}
    </Hint>
  );
}

export function TrackWait({ row, scale, layout }: TrackViewProps) {
  const { wait, waitContinues, waitDone, restWidth, restLabel } = layout;
  if (!wait) {
    return null;
  }
  return (
    <Hint
      content={<StatusTip row={row} />}
      className={`seg seg-wait${waitContinues ? " seg-pill" : ""}`}
      style={
        waitContinues
          ? ({
              left: scale.x(wait.start),
              width: Math.max(3, waitDone) + restWidth,
              "--pill-fill": "var(--stage-wait)",
              color: STAGE_INK.queue,
            } as CSSProperties)
          : { left: scale.x(wait.start), width: Math.max(3, waitDone) }
      }
    >
      {waitContinues ? (
        <ProgressPill
          doneWidth={Math.max(3, waitDone)}
          doneLabel={fit(wait.labels, Math.max(3, waitDone) + restWidth - labelRoom(restLabel))}
          restLabel={restLabel}
        />
      ) : (
        hasText(fit(wait.labels, waitDone)) && (
          <span className="seg-label num">{fit(wait.labels, waitDone)}</span>
        )
      )}
    </Hint>
  );
}
