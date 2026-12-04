import { hasText } from "./text.js";
import { matchScore, rollup } from "./flow-matching.js";
import { typicalOf } from "./flow-statistics.js";
import { ms } from "./time.js";
export function flowNode(g, context) {
    const { span, jobDurations, basesOf, layer } = context;
    const starts = g.jobs.map((j) => ms(j.start));
    const ends = g.jobs.map((j) => (hasText(j.end) ? ms(j.end) : null));
    // Every job this group has ever run at this stage, pooled: the history for a job with no record of its own
    // (a new matrix leg) and for a group that has not started yet.
    const pooled = Object.entries(jobDurations)
        .flatMap(([key, secs]) => key.startsWith(`${span.kind}:`) &&
        matchScore(key.slice(span.kind.length + 1), basesOf.get(g.id) ?? [g.label]) > 0
        ? secs
        : [])
        .toSorted((a, b) => a - b);
    const jobHistory = g.jobs.map((j) => jobDurations[`${span.kind}:${j.name}`] ?? pooled);
    const usuals = (g.jobs.length ? jobHistory : [pooled]).flatMap((h) => {
        const t = typicalOf(h);
        return t === null ? [] : [t];
    });
    return {
        id: g.id,
        label: g.label,
        status: rollup(g.jobs),
        jobs: g.jobs,
        failed: g.jobs.filter((j) => j.outcome === "failure"),
        start: starts.length ? Math.min(...starts) : null,
        end: ends.length && ends.every((e) => e !== null) ? Math.max(...ends) : null,
        usual: usuals.length ? Math.max(...usuals) : null,
        jobHistory,
        history: pooled,
        layer: layer.get(g.id),
        order: 0,
        critical: false,
    };
}
//# sourceMappingURL=flow-nodes.js.map