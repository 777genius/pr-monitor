const KEY_PREFIX = "inflight:view:v1:";
const GROUPS = ["stage", "conversation", "none"];
const ORDERS = ["merge", "activity", "created", "number"];
const isPrefs = (v) => {
    if (typeof v !== "object" || v === null) {
        return false;
    }
    const p = v;
    return (typeof p.pxPerMin === "number" &&
        Number.isFinite(p.pxPerMin) &&
        p.pxPerMin >= 0.3 &&
        p.pxPerMin <= 24 &&
        typeof p.leftBeforeNowMs === "number" &&
        Number.isFinite(p.leftBeforeNowMs) &&
        typeof p.scrollTop === "number" &&
        Number.isFinite(p.scrollTop) &&
        p.scrollTop >= 0 &&
        GROUPS.includes(p.group) &&
        ORDERS.includes(p.order));
};
/** The saved layout, or null when there is none or it is from an older shape of the board. */
export function loadViewPrefs(projectKey) {
    try {
        const raw = localStorage.getItem(KEY_PREFIX + encodeURIComponent(projectKey));
        if (raw === null) {
            return null;
        }
        const parsed = JSON.parse(raw);
        return isPrefs(parsed) ? parsed : null;
    }
    catch {
        return null;
    }
}
export function saveViewPrefs(projectKey, prefs) {
    try {
        localStorage.setItem(KEY_PREFIX + encodeURIComponent(projectKey), JSON.stringify(prefs));
    }
    catch {
        /* Preferences are optional. */
    }
}
//# sourceMappingURL=view-prefs.js.map