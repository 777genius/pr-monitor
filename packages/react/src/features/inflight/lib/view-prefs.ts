import type { GroupBy, OrderBy } from "./derive.js";

/** How the board was last laid out in this browser, so a reload opens where it was left. */
export interface ViewPrefs {
  pxPerMin: number;
  /** The left edge of the timeline as a distance before now, so the view moves with the clock instead of freezing at a time. */
  leftBeforeNowMs: number;
  scrollTop: number;
  group: GroupBy;
  order: OrderBy;
}

const KEY_PREFIX = "inflight:view:v1:";
const GROUPS: GroupBy[] = ["stage", "conversation", "none"];
const ORDERS: OrderBy[] = ["merge", "activity", "created", "number"];

const isPrefs = (v: unknown): v is ViewPrefs => {
  if (typeof v !== "object" || v === null) return false;
  const p = v as Record<string, unknown>;
  return (
    typeof p.pxPerMin === "number" &&
    typeof p.leftBeforeNowMs === "number" &&
    typeof p.scrollTop === "number" &&
    GROUPS.includes(p.group as GroupBy) &&
    ORDERS.includes(p.order as OrderBy)
  );
};

/** The saved layout, or null when there is none or it is from an older shape of the board. */
export function loadViewPrefs(projectKey: string): ViewPrefs | null {
  const raw = localStorage.getItem(KEY_PREFIX + encodeURIComponent(projectKey));
  if (raw === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Written by something else or cut off: forget it rather than fail the board.
    localStorage.removeItem(KEY_PREFIX + encodeURIComponent(projectKey));
    return null;
  }
  return isPrefs(parsed) ? parsed : null;
}

export function saveViewPrefs(projectKey: string, prefs: ViewPrefs): void {
  localStorage.setItem(KEY_PREFIX + encodeURIComponent(projectKey), JSON.stringify(prefs));
}
