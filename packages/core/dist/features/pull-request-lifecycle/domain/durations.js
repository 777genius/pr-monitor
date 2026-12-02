/** Missing, reversed or invalid timestamps never produce a fabricated duration. */
export function elapsedMs(start, end) {
    if (start === null || end === null) {
        return null;
    }
    const from = Date.parse(start);
    const to = Date.parse(end);
    return Number.isFinite(from) && Number.isFinite(to) && to >= from ? to - from : null;
}
export function formatDuration(milliseconds) {
    if (milliseconds === null || !Number.isFinite(milliseconds) || milliseconds < 0) {
        return "Unknown";
    }
    const seconds = Math.floor(milliseconds / 1000);
    if (seconds < 60) {
        return `${seconds}s`;
    }
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) {
        return `${minutes}m ${seconds % 60}s`;
    }
    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
        return `${hours}h ${minutes % 60}m`;
    }
    return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}
//# sourceMappingURL=durations.js.map