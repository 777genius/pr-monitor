import type { ReactNode } from "react";
import { formatClock, formatDuration, ms } from "../lib/time.js";
import { hasText } from "../lib/values.js";
import type { Marker, Pr } from "../model.js";
import { Tip } from "./Tip.js";

/** Marks an agent leaves on this Mac: what each one was, in plain words. */
export const LOCAL_MARK_LEAD: Partial<Record<Marker["kind"], string>> = {
  commit: "A commit on this Mac, with the commit hooks it ran.",
  push: "Pushed from this Mac, which started CI on GitHub.",
  gate: "A local CI check run on this Mac before pushing.",
};

export function MarkerTip({ marker, pr }: { marker: Marker; pr?: Pr }) {
  const facts: Array<[string, ReactNode]> = [["At", formatClock(ms(marker.at))]];
  if (marker.durationMs !== undefined) {
    facts.push(["Took", formatDuration(marker.durationMs)]);
  }
  if (hasText(LOCAL_MARK_LEAD[marker.kind]) && pr?.local) {
    facts.push(["Where", pr.local.worktree.split("/").slice(-2).join("/")]);
  }
  return (
    <Tip
      mark={{ kind: "marker", marker: marker.kind, ok: marker.ok }}
      title={marker.label}
      tone={marker.ok ? undefined : "var(--danger)"}
      state={marker.ok ? undefined : "failed"}
      lead={LOCAL_MARK_LEAD[marker.kind]}
      facts={facts}
    />
  );
}
