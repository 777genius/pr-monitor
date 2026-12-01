import { ArrowUpRight01Icon, Cancel01Icon } from "@theexperiencecompany/gaia-icons/solid-rounded";
import { Button } from "@heroui/react";
import type { Flow } from "../lib/flow.js";
import { useOpenUrl } from "../lib/context.js";
import { formatClock, formatDuration, ms } from "../lib/time.js";
import { hasText } from "../lib/values.js";
import type { Pr, Span } from "../model.js";
import { PrLink } from "./Text.js";
import { nodeDuration } from "./run-geometry.js";

function SheetActions({ span, onClose }: { span: Span; onClose: () => void }) {
  const openUrl = useOpenUrl();
  return (
    <div className="sheet-actions">
      {hasText(span.url) && (
        <Button
          size="sm"
          variant="tertiary"
          onPress={() => {
            openUrl(span.url!);
          }}
        >
          Open on GitHub <ArrowUpRight01Icon size={12} />
        </Button>
      )}
      <Button size="sm" variant="ghost" isIconOnly aria-label="Close run graph" onPress={onClose}>
        <Cancel01Icon size={16} />
      </Button>
    </div>
  );
}

export function RunSheetHeader({
  pr,
  span,
  flow,
  now,
  onClose,
}: {
  pr: Pr;
  span: Span;
  flow: Flow;
  now: number;
  onClose: () => void;
}) {
  const wall = (hasText(span.end) ? ms(span.end) : now) - ms(span.start);
  const hold = flow.holdingUp;
  return (
    <header className="sheet-head">
      <div className="sheet-title">
        <PrLink n={pr.number} className="sheet-pr" />
        <span className="sheet-name">{span.label}</span>
        <span className={`sheet-outcome o-${hasText(span.end) ? span.outcome : "running"}`}>
          {hasText(span.end) ? span.outcome : "running"}
        </span>
      </div>
      <div className="sheet-facts num">
        <span>
          {formatClock(ms(span.start))}, {formatDuration(wall)}{" "}
          {hasText(span.end) ? "wall clock" : "so far"}
        </span>
        <span>
          {flow.ran === flow.total
            ? `${flow.ran} jobs`
            : `${flow.ran} of ${flow.total} jobs so far`}
        </span>
        {hold && (
          <span>
            {hasText(span.end) ? "slowest" : "waiting on"} <b>{hold.label}</b>
            {nodeDuration(hold, now) !== null && ` at ${formatDuration(nodeDuration(hold, now)!)}`}
          </span>
        )}
        <span className="sheet-key">
          <i className="key-critical" /> Longest chain: each job waited on the one before, so
          together they set how long the run took
        </span>
      </div>
      <SheetActions span={span} onClose={onClose} />
    </header>
  );
}
