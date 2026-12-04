import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { projectSnapshot } from "@pr-monitor/core";
import { panelStyle } from "./presentation.js";
import { CheckHistory, ReviewHistory } from "./check-review-history.js";
import { ObservationLanes, SnapshotHeader, SnapshotNotices } from "./timeline-summary.js";
import { WorkflowHistory } from "./workflow-history.js";
/** Read-only presentation: the host supplies a snapshot and the clock, and owns every IO action. */
export function PullRequestTimeline({ snapshot, now, refreshing = false, error, onOpenUrl, }) {
    const view = projectSnapshot(snapshot, now);
    const historical = view.stale || Boolean(error);
    const display = { snapshot, now: historical ? snapshot.fetchedAt : now, historical, onOpenUrl };
    return (_jsxs("section", { "aria-label": `Timeline for pull request #${snapshot.pullRequest.number}`, "aria-busy": refreshing, style: panelStyle, children: [_jsx(SnapshotHeader, { snapshot: snapshot, view: view, historical: historical, refreshing: refreshing, onOpenUrl: onOpenUrl }), _jsx(SnapshotNotices, { snapshot: snapshot, historical: historical, error: error }), _jsx(ObservationLanes, { view: view, historical: historical }), _jsx(WorkflowHistory, { ...display }), _jsx(CheckHistory, { ...display }), _jsx(ReviewHistory, { ...display })] }));
}
//# sourceMappingURL=pull-request-timeline.js.map