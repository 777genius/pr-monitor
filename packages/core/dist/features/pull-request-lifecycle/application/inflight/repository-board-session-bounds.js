export function clampIntervals(intervals, start, now) {
    const projected = [];
    for (const [first, last] of intervals.slice(0, 300)) {
        const a = Date.parse(first), b = Date.parse(last);
        if (!Number.isFinite(a) || !Number.isFinite(b) || b < a || b < start || a > now) {
            continue;
        }
        projected.push([
            new Date(Math.max(a, start)).toISOString(),
            new Date(Math.min(b, now)).toISOString(),
        ]);
    }
    return projected.toSorted((a, b) => a[0].localeCompare(b[0]));
}
export function clampMessage(message, start, now) {
    if (!message || !message.text.trim()) {
        return null;
    }
    const at = Date.parse(message.at);
    if (!Number.isFinite(at) || at < start || at > now) {
        return null;
    }
    return { role: message.role, text: message.text.slice(0, 280), at: new Date(at).toISOString() };
}
function isControl(character) {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127;
}
export function sessionFolder(folder, fallback) {
    const relative = folder
        .replaceAll("\\", "/")
        .split("/")
        .filter((part) => part.length > 0 && part !== "." && part !== "..")
        .slice(-3)
        .join("/");
    return (Array.from(relative)
        .filter((character) => {
        const code = character.charCodeAt(0);
        return (!isControl(character) &&
            !(code >= 0x202a && code <= 0x202e) &&
            !(code >= 0x2066 && code <= 0x2069));
    })
        .join("")
        .slice(0, 120) || fallback);
}
export function branchActivity(source, start, now) {
    const activity = {};
    for (const [branch, intervals] of Object.entries(source.branchActivity).slice(0, 20)) {
        if (!branch || branch.length > 200 || Array.from(branch).some(isControl)) {
            continue;
        }
        const projected = clampIntervals(intervals, start, now);
        if (projected.length) {
            activity[branch] = projected;
        }
    }
    return activity;
}
export function sessionBounds(source, activity, windowStart, now) {
    const sourceStart = Date.parse(source.start);
    const sourceEnd = Date.parse(source.end);
    const start = Math.max(windowStart, Number.isFinite(sourceStart) ? sourceStart : Date.parse(activity[0][0]), Date.parse(activity[0][0]));
    const activityEnd = activity.reduce((latest, interval) => (interval[1] > latest ? interval[1] : latest), activity[0][1]);
    const end = Math.min(now, Number.isFinite(sourceEnd) ? sourceEnd : Date.parse(activityEnd), Date.parse(activityEnd));
    return Number.isFinite(start) && Number.isFinite(end) && end >= start
        ? { start: new Date(start).toISOString(), end: new Date(end).toISOString() }
        : null;
}
//# sourceMappingURL=repository-board-session-bounds.js.map