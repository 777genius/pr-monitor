import { projectSnapshot, type PullRequestSnapshot, type ReaderError } from "@pr-monitor/core";
import { panelStyle } from "./presentation.js";
import { CheckHistory, ReviewHistory } from "./check-review-history.js";
import { ObservationLanes, SnapshotHeader, SnapshotNotices } from "./timeline-summary.js";
import { WorkflowHistory } from "./workflow-history.js";

export interface PullRequestTimelineProps {
  readonly snapshot: PullRequestSnapshot;
  readonly now: string;
  readonly refreshing?: boolean | undefined;
  readonly error?: ReaderError | null | undefined;
  readonly onOpenUrl?: ((url: string) => void) | undefined;
}

/** Read-only presentation: the host supplies a snapshot and the clock, and owns every IO action. */
export function PullRequestTimeline({
  snapshot,
  now,
  refreshing = false,
  error,
  onOpenUrl,
}: PullRequestTimelineProps) {
  const view = projectSnapshot(snapshot, now);
  const historical = view.stale || Boolean(error);
  const display = { snapshot, now: historical ? snapshot.fetchedAt : now, historical, onOpenUrl };
  return (
    <section
      aria-label={`Timeline for pull request #${snapshot.pullRequest.number}`}
      aria-busy={refreshing}
      style={panelStyle}
    >
      <SnapshotHeader
        snapshot={snapshot}
        view={view}
        historical={historical}
        refreshing={refreshing}
        onOpenUrl={onOpenUrl}
      />
      <SnapshotNotices snapshot={snapshot} historical={historical} error={error} />
      <ObservationLanes view={view} historical={historical} />
      <WorkflowHistory {...display} />
      <CheckHistory {...display} />
      <ReviewHistory {...display} />
    </section>
  );
}
