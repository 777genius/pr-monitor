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
  if (typeof v !== "object" || v === null) {
    return false;
  }
  const p = v as Record<string, unknown>;
  return (
    typeof p.pxPerMin === "number" &&
    Number.isFinite(p.pxPerMin) &&
    p.pxPerMin >= 0.3 &&
    p.pxPerMin <= 24 &&
    typeof p.leftBeforeNowMs === "number" &&
    Number.isFinite(p.leftBeforeNowMs) &&
    typeof p.scrollTop === "number" &&
    Number.isFinite(p.scrollTop) &&
    p.scrollTop >= 0 &&
    GROUPS.includes(p.group as GroupBy) &&
    ORDERS.includes(p.order as OrderBy)
  );
};

/** The saved layout, or null when there is none or it is from an older shape of the board. */
export function loadViewPrefs(projectKey: string): ViewPrefs | null {
  try {
    const raw = localStorage.getItem(KEY_PREFIX + encodeURIComponent(projectKey));
    if (raw === null) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    return isPrefs(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveViewPrefs(projectKey: string, prefs: ViewPrefs): void {
  try {
    localStorage.setItem(KEY_PREFIX + encodeURIComponent(projectKey), JSON.stringify(prefs));
  } catch {
    /* Preferences are optional. */
  }
}
