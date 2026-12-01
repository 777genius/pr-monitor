import { memo } from "react";
import { inflightSpanKey } from "@pr-monitor/core";
import type { Row } from "../lib/derive.js";
import type { Scale } from "../lib/time.js";
import { TrackForecast, TrackNext } from "./TrackForecast.js";
import { AgentMark, TrackActivity, TrackLocalMarks, TrackLocalRuns } from "./TrackLocal.js";
import { TrackMarkers, TrackShipped } from "./TrackMarks.js";
import { TrackStage, TrackWait } from "./TrackStages.js";
import { trackLayout } from "./track-layout.js";

interface Props {
  row: Row;
  scale: Scale;
  now: number;
  history: boolean;
  onOpenRun: (pr: number, spanKey: string) => void;
}

export const Track = memo(function Track({ row, scale, now, history, onOpenRun }: Props) {
  const layout = trackLayout(row, scale, now);
  const barLeft = scale.x(layout.start);
  const view = { row, scale, now, layout };
  return (
    <div className={`track${history ? " history" : ""}`} style={{ width: scale.width }}>
      <div
        className={`bar bar-${row.pr.state}`}
        style={{ left: barLeft, width: Math.max(4, scale.x(layout.end) - barLeft) }}
      />
      {layout.stages.map((s) => (
        <TrackStage key={inflightSpanKey(s)} {...view} span={s} onOpenRun={onOpenRun} />
      ))}
      <TrackWait {...view} />
      <TrackForecast {...view} />
      {!history && <TrackNext {...view} />}
      <TrackMarkers pr={row.pr} scale={scale} />
      {!history && <AgentMark row={row} scale={scale} />}
      <TrackShipped {...view} />
      {!history && <TrackActivity row={row} scale={scale} />}
      {!history && <TrackLocalRuns {...view} />}
      {!history && <TrackLocalMarks row={row} scale={scale} />}
    </div>
  );
});
