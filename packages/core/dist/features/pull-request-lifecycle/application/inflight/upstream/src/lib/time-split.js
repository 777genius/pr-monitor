import { hasText } from "./text.js";
import { ms } from "./time.js";
export const SPLIT_WINDOW_MS = 24 * 60 * 60_000;
export const BUCKET_LABEL = {
    ready: "ready, not queued",
    checks: "checks",
    queue: "merge queue",
    red: "red, waiting on a fix",
    shipping: "master build and deploy",
};
/** The same, short enough for the top bar. */
export const BUCKET_SHORT = {
    ready: "ready, not queued",
    checks: "in checks",
    queue: "in the queue",
    red: "red",
    shipping: "shipping",
};
export const BUCKET_FILL = {
    ready: "var(--pr-open)",
    checks: "var(--text-3)",
    queue: "var(--queue)",
    red: "var(--danger)",
    shipping: "var(--ship)",
};
const BUCKET_OF = {
    ready: "ready",
    checks: "checks",
    queue: "queue",
    verify: "shipping",
    deploy: "shipping",
};
/**
 * Where PR time went over the last day, summed over every PR: each stage's time, plus the time a PR sat red between a
 * failed run and its next one. Parallel PRs add up, so the total is PR-hours, not wall-clock hours.
 */
export function timeSplit(prs, now) {
    const from = now - SPLIT_WINDOW_MS;
    const sums = { ready: 0, checks: 0, queue: 0, red: 0, shipping: 0 };
    // One PR contributes at most one bucket at any instant. Parallel PRs still add.
    // Later lifecycle stages take precedence over earlier stages; an observed stage
    // takes precedence over the inferred wait after a failure.
    const precedence = ["shipping", "queue", "checks", "ready", "red"];
    for (const pr of prs) {
        const events = [];
        const add = (bucket, start, end) => {
            const left = Math.max(start, from);
            const right = Math.min(end, now);
            if (!Number.isFinite(left) || !Number.isFinite(right) || right <= left) {
                return;
            }
            events.push({ at: left, bucket, delta: 1 }, { at: right, bucket, delta: -1 });
        };
        const timeline = pr.spans
            .filter((s) => s.kind !== "local")
            .toSorted((a, b) => ms(a.start) - ms(b.start));
        for (const s of timeline) {
            const bucket = BUCKET_OF[s.kind];
            if (bucket && (hasText(s.end) || s.current !== false)) {
                add(bucket, ms(s.start), hasText(s.end) ? ms(s.end) : now);
            }
        }
        timeline.forEach((s, i) => {
            if (s.outcome !== "failure" || !hasText(s.end)) {
                return;
            }
            const next = timeline[i + 1];
            if (next) {
                add("red", ms(s.end), ms(next.start));
            }
            else if (pr.state === "open" && s.current !== false) {
                add("red", ms(s.end), now);
            }
        });
        const active = { ready: 0, checks: 0, queue: 0, red: 0, shipping: 0 };
        let previous = from;
        for (const event of events.toSorted((a, b) => a.at - b.at)) {
            const bucket = precedence.find((candidate) => active[candidate] > 0);
            if (bucket) {
                sums[bucket] += event.at - previous;
            }
            active[event.bucket] += event.delta;
            previous = event.at;
        }
    }
    const totalMs = Object.values(sums).reduce((a, b) => a + b, 0);
    const parts = Object.keys(sums)
        .flatMap((bucket) => sums[bucket] > 0 ? [{ bucket, ms: sums[bucket], share: sums[bucket] / totalMs }] : [])
        .toSorted((a, b) => b.ms - a.ms);
    return { totalMs, parts };
}
//# sourceMappingURL=time-split.js.map