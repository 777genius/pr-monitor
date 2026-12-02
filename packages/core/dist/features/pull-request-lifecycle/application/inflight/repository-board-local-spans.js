/** Original assemble.ts local rail: only a paired completed command longer than one minute. */
export function localEventSpans(markers, generatedAt) {
    const now = Date.parse(generatedAt);
    if (!Number.isFinite(now)) {
        return [];
    }
    return markers.flatMap((marker) => {
        const duration = marker.durationMs;
        const start = Date.parse(marker.at);
        if (duration === undefined ||
            !Number.isFinite(duration) ||
            duration <= 60_000 ||
            !Number.isFinite(start) ||
            start + duration > now) {
            return [];
        }
        return [
            {
                id: JSON.stringify(["local", marker.id]),
                kind: "local",
                start: marker.at,
                end: new Date(start + duration).toISOString(),
                outcome: marker.ok ? "success" : "failure",
                label: marker.label,
            },
        ];
    });
}
//# sourceMappingURL=repository-board-local-spans.js.map