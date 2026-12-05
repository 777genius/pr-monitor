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
/** The saved layout, or null when there is none or it is from an older shape of the board. */
export declare function loadViewPrefs(projectKey: string): ViewPrefs | null;
export declare function saveViewPrefs(projectKey: string, prefs: ViewPrefs): void;
//# sourceMappingURL=view-prefs.d.ts.map