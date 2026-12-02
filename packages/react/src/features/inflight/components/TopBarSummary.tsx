import { Button, Tooltip } from "@heroui/react";
import { AlertCircleIcon, Globe02Icon } from "@theexperiencecompany/gaia-icons/solid-rounded";
import { useBoardOverlayBoundary, useSnapshot } from "../lib/context.js";
import type { Summary } from "../lib/derive.js";
import { formatClock, formatEta, formatIn } from "../lib/time.js";
import { hasNonZeroNumber } from "../lib/values.js";
import type { Accuracy, Registry } from "../model.js";
import { LiveImages } from "./ImageList.js";
import { Hint } from "./Text.js";
import { Tip } from "./Tips.js";
import { AccuracyChip, PrList } from "./TopBarStats.js";

const NEXT_SHOWN = 3;

export function TopBarNeeds({ summary }: { summary: Summary }) {
  const { ready, failing, review } = summary.needYou;
  const coverage = useSnapshot().evidenceCoverage;
  const partialNeeds =
    coverage !== undefined &&
    (coverage.checks !== "complete" ||
      coverage.agents !== "complete" ||
      coverage.reviews !== "complete");
  const needs = ready + failing + review;
  const parts = [
    ready && `${ready} to queue`,
    failing && `${failing} failing, nobody fixing`,
    review && `${review} in review`,
  ].filter(Boolean);
  return (
    <Hint
      className={`tb-block tb-needs${needs ? "" : " calm"}`}
      content={
        <Tip
          wide
          title={
            needs
              ? `${needs} ${needs === 1 ? "PR needs" : "PRs need"} you`
              : partialNeeds
                ? "No confirmed items; evidence incomplete"
                : "Nothing needs you"
          }
          lead="PRs only a person can move: green but not in the merge queue, failing with no agent on them, or holding unresolved review threads."
          list={
            summary.needYou.prs.length
              ? [<PrList key="prs" prs={summary.needYou.prs} />]
              : undefined
          }
        />
      }
    >
      <AlertCircleIcon size={16} />
      <span className="tb-n num">{needs}</span>
      <span className="tb-label">{needs === 1 ? "needs you" : "need you"}</span>
      {(parts.length > 0 || partialNeeds) && (
        <span className="tb-sub">
          {[...parts, ...(partialNeeds ? ["partial evidence"] : [])].join(" · ")}
        </span>
      )}
    </Hint>
  );
}

export function TopBarNext({
  summary,
  accuracy,
  now,
  onJump,
}: {
  summary: Summary;
  accuracy: Accuracy;
  now: number;
  onJump: (pr: number) => void;
}) {
  const boundary = useBoardOverlayBoundary();
  const coverage = useSnapshot().evidenceCoverage;
  const productionUnknown = coverage !== undefined && coverage.production !== "complete";
  return (
    <div className="tb-block tb-next">
      <Globe02Icon size={16} />
      <span className="tb-label">Next live</span>
      <AccuracyChip accuracy={accuracy} />
      {summary.next.length === 0 && (
        <span className="tb-sub">
          {productionUnknown ? "production evidence incomplete" : "nothing on its way"}
        </span>
      )}
      {summary.next.slice(0, NEXT_SHOWN).map((n) => (
        <Tooltip key={n.pr} delay={200} closeDelay={0}>
          <Button
            size="sm"
            variant="ghost"
            className="tb-next-item"
            onPress={() => {
              onJump(n.pr);
            }}
          >
            <span className="num">#{n.pr}</span>
            <span className="num tb-at">{formatIn(n.at, now)}</span>
          </Button>
          <Tooltip.Content
            {...boundary}
            placement="bottom"
            className="max-w-xl break-normal text-sm"
          >
            <Tip
              title={n.title}
              state={n.stage}
              facts={[["Live", formatEta(n.at, now)]]}
              hint="Click to jump to the row"
            />
          </Tooltip.Content>
        </Tooltip>
      ))}
    </div>
  );
}

export function TopBarLanded({ summary, registry }: { summary: Summary; registry: Registry }) {
  return (
    <Hint
      className="tb-block tb-landed"
      content={
        <Tip
          wide
          title={`${summary.landed} landed`}
          lead="PRs merged in the window, newest first: live in production, or merged with nothing to deploy where it says so."
          list={[<PrList key="prs" prs={summary.landedPrs} />]}
          sections={
            registry.live.length
              ? [
                  {
                    title: registry.live.some((item) => item.observationOnly === true)
                      ? "Production source observations"
                      : "Production runs now",
                    body: <LiveImages live={registry.live} />,
                  },
                ]
              : undefined
          }
        />
      }
    >
      <span className="tb-n num">{summary.landed}</span>
      <span className="tb-label">landed</span>
      {hasNonZeroNumber(summary.lastDeploy) && (
        <span className="tb-sub num">last deploy {formatClock(summary.lastDeploy)}</span>
      )}
    </Hint>
  );
}
