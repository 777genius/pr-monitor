import { hasText } from "../lib/values.js";
import { ms, type Scale } from "../lib/time.js";
import type { Marker, Pr } from "../model.js";
import { Hint } from "./Text.js";
import { MarkerTip } from "./Tips.js";
import { ShippedNoteTip } from "./RowTips.js";
import { NEXT_GAP_PX } from "./TrackForecast.js";
import type { TrackViewProps } from "./track-layout.js";

const BAR_MARKERS = new Set<Marker["kind"]>([
  "opened",
  "enqueued",
  "ejected",
  "merged",
  "deployed",
]);

export function TrackMarkers({ pr, scale }: { pr: Pr; scale: Scale }) {
  return pr.markers.flatMap((m) =>
    BAR_MARKERS.has(m.kind)
      ? [
          <Hint
            key={`${m.kind}-${m.at}`}
            content={<MarkerTip marker={m} />}
            className={`marker marker-${m.kind}`}
            style={{ left: scale.x(ms(m.at)) }}
          />,
        ]
      : [],
  );
}

export function TrackShipped({ layout, scale }: TrackViewProps) {
  const { shipped, end } = layout;
  if (!hasText(shipped)) {
    return null;
  }
  return (
    <Hint
      content={<ShippedNoteTip />}
      className="shipped-note num"
      style={{ left: scale.x(end) + NEXT_GAP_PX }}
    >
      {shipped}
    </Hint>
  );
}
