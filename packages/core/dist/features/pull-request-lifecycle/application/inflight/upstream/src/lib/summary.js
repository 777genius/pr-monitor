const item = (r, why) => ({
    pr: r.pr.number,
    title: r.pr.title,
    why: why ?? r.status.text,
});
import { hasText } from "./text.js";
import { sectionOf } from "./sections.js";
import { lastSpanOf } from "./span-selection.js";
import { ms } from "./time.js";
export const liveAt = (r) => {
    const d = lastSpanOf(r.pr, ["deploy"]);
    return d !== undefined && hasText(d.end) && d.outcome === "success"
        ? ms(d.end)
        : ms(r.pr.mergedAt ?? r.pr.createdAt);
};
export function summarize(rows) {
    const inSection = (k) => rows.filter((r) => sectionOf(r) === k);
    const deployedSpans = rows.flatMap((r) => {
        const d = lastSpanOf(r.pr, ["deploy"]);
        return d?.outcome === "success" && hasText(d.end) ? [d] : [];
    });
    const ready = inSection("ready");
    const failing = inSection("failing").filter((r) => r.status.tone === "danger" &&
        (!r.pr.evidenceCoverage || r.pr.evidenceCoverage.agents === "complete"));
    const review = inSection("review");
    const landed = rows.filter((r) => r.pr.state === "merged");
    return {
        needYou: {
            ready: ready.length,
            failing: failing.length,
            review: review.length,
            prs: [
                ...ready.map((r) => item(r, r.status.fact)),
                ...failing.map((r) => item(r, r.status.next)),
                ...review.map((r) => item(r, r.status.fact)),
            ],
        },
        next: rows
            .flatMap((r) => typeof r.forecast.landsAt === "number" &&
            r.forecast.landsAt !== 0 &&
            !Number.isNaN(r.forecast.landsAt)
            ? [
                {
                    pr: r.pr.number,
                    at: r.forecast.landsAt,
                    title: r.pr.title,
                    stage: r.status.text,
                    position: r.pr.queue?.position ?? Number.MAX_SAFE_INTEGER,
                },
            ]
            : [])
            .toSorted((a, b) => a.at - b.at || a.position - b.position),
        landed: landed.length,
        landedPrs: landed
            .toSorted((a, b) => liveAt(b) - liveAt(a))
            .map((r) => item(r, r.status.kind === "live"
            ? r.pr.productionEvidence
                ? `live observed at ${r.status.fact}`
                : `live at ${r.status.fact}`
            : r.status.fact)),
        lastDeploy: deployedSpans.length ? Math.max(...deployedSpans.map((d) => ms(d.end))) : null,
    };
}
export function deploys(rows) {
    const byRun = new Map();
    for (const r of rows) {
        const d = lastSpanOf(r.pr, ["deploy"]);
        if (!r.pr.shippedBy || d?.outcome !== "success" || !hasText(d.end)) {
            continue;
        }
        const entry = byRun.get(r.pr.shippedBy.runId) ?? {
            at: ms(d.end),
            start: ms(d.start),
            url: r.pr.shippedBy.url,
            sha: r.pr.shippedBy.sha,
            jobs: d.lanes ?? [],
            prs: [],
        };
        entry.prs.push({ number: r.pr.number, title: r.pr.title });
        byRun.set(r.pr.shippedBy.runId, entry);
    }
    return [...byRun.values()].toSorted((a, b) => a.at - b.at);
}
//# sourceMappingURL=summary.js.map