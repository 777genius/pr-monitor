import { jsx as _jsx } from "react/jsx-runtime";
import { formatClock, formatDuration, ms } from "../lib/time.js";
import { hasText } from "../lib/values.js";
import { Tip } from "./Tip.js";
/** Marks an agent leaves on this Mac: what each one was, in plain words. */
export const LOCAL_MARK_LEAD = {
    commit: "A commit on this Mac, with the commit hooks it ran.",
    push: "Pushed from this Mac, which started CI on GitHub.",
    gate: "A local CI check run on this Mac before pushing.",
};
export function MarkerTip({ marker, pr }) {
    const facts = [["At", formatClock(ms(marker.at))]];
    if (marker.durationMs !== undefined) {
        facts.push(["Took", formatDuration(marker.durationMs)]);
    }
    if (hasText(LOCAL_MARK_LEAD[marker.kind]) && pr?.local) {
        facts.push(["Where", pr.local.worktree.split("/").slice(-2).join("/")]);
    }
    return (_jsx(Tip, { mark: { kind: "marker", marker: marker.kind, ok: marker.ok }, title: marker.label, tone: marker.ok ? undefined : "var(--danger)", state: marker.ok ? undefined : "failed", lead: LOCAL_MARK_LEAD[marker.kind], facts: facts }));
}
//# sourceMappingURL=MarkerTip.js.map