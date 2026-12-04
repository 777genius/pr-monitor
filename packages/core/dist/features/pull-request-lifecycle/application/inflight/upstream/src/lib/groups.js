import { SECTION_MEANING, SUMMARY_MEANING } from "./explain.js";
import { SECTIONS, sectionOf, SORT, sectionSummary } from "./sections.js";
import { TOOL_NAME } from "./tools.js";
import { formatClock, ms } from "./time.js";
export function keepStacksTogether(sorted) {
    const out = [];
    const placed = new Set();
    for (const r of sorted) {
        if (placed.has(r.pr.number)) {
            continue;
        }
        const members = r.stack
            ? sorted
                .filter((m) => m.stack?.root === r.stack.root)
                .toSorted((a, b) => a.stack.depth - b.stack.depth)
            : [r];
        for (const m of members) {
            out.push(m);
            placed.add(m.pr.number);
        }
    }
    return out;
}
export const GROUP_LABEL = {
    stage: "Stage",
    conversation: "Conversation",
    none: "No grouping",
};
export const ORDER_LABEL = {
    merge: "Merge status",
    activity: "Last activity",
    created: "Created",
    number: "PR number",
};
export const lastActivity = (r) => Math.max(ms(r.pr.markers.at(-1)?.at ?? r.pr.createdAt), ...r.sessions.flatMap((s) => (s.branchActivity[r.pr.branch] ?? []).map((b) => ms(b[1]))));
export const isHistory = (r) => sectionOf(r) === "landed" || sectionOf(r) === "quiet";
export const PIPELINE = new Map(SECTIONS.map((s, i) => [s.key, i]));
export function comparator(order) {
    if (order === "activity") {
        return (a, b) => lastActivity(b) - lastActivity(a);
    }
    if (order === "created") {
        return (a, b) => ms(b.pr.createdAt) - ms(a.pr.createdAt);
    }
    if (order === "number") {
        return (a, b) => b.pr.number - a.pr.number;
    }
    return (a, b) => PIPELINE.get(sectionOf(a)) - PIPELINE.get(sectionOf(b)) || SORT[sectionOf(a)](a, b);
}
export const sorted = (rows, order) => keepStacksTogether(rows.toSorted(comparator(order)));
export function stageGroups(rows, now, order) {
    return SECTIONS.flatMap((s) => {
        const list = sorted(rows.filter((r) => sectionOf(r) === s.key), order);
        return list.length
            ? [
                {
                    ...s,
                    rows: list,
                    summary: sectionSummary(s.key, list, now),
                    explain: SECTION_MEANING[s.key],
                    summaryExplain: SUMMARY_MEANING[s.key] ?? null,
                },
            ]
            : [];
    });
}
export function conversationGroups(rows, order) {
    const bySession = new Map();
    for (const r of rows) {
        const key = r.lead?.id ?? "none";
        const list = bySession.get(key) ?? [];
        list.push(r);
        bySession.set(key, list);
    }
    const groups = [...bySession].map(([key, list]) => {
        const session = list[0]?.lead;
        // Legacy original snapshots have no source coverage contract. Live projections
        // always carry coverage and must keep the portable, evidence-scoped wording.
        const legacy = list.every((row) => row.pr.evidenceCoverage === undefined);
        return {
            key,
            title: session?.title ?? (legacy ? "No session found on this Mac" : "No linked session"),
            summary: session
                ? session.state === "running"
                    ? "working now"
                    : session.state === "unknown"
                        ? "live state unknown"
                        : `idle since ${formatClock(ms(session.end))}`
                : null,
            explain: session
                ? `PRs this ${TOOL_NAME[session.tool]} session worked on, by the branches it had checked out.`
                : legacy
                    ? "PRs whose branches no agent session on this Mac has worked on."
                    : "PRs whose branches no linked session was observed for.",
            summaryExplain: null,
            tone: session?.state === "running" ? "live" : "muted",
            icon: "working",
            rows: sorted(list, order),
            history: false,
            ...(session ? { session } : {}),
        };
    });
    return groups.toSorted((a, b) => Number(b.session?.state === "running") - Number(a.session?.state === "running") ||
        Number(a.key === "none") - Number(b.key === "none") ||
        b.rows.length - a.rows.length);
}
export function groupRows(rows, now, group, order) {
    if (group === "stage") {
        return stageGroups(rows, now, order);
    }
    const active = rows.filter((r) => !isHistory(r));
    const history = stageGroups(rows.filter(isHistory), now, order);
    if (group === "conversation") {
        return [...conversationGroups(active, order), ...history];
    }
    const all = {
        key: "all",
        title: "Open work",
        summary: null,
        explain: "Every open PR in one list.",
        summaryExplain: null,
        tone: "neutral",
        icon: "open",
        rows: sorted(active, order),
        history: false,
    };
    return [all, ...history];
}
//# sourceMappingURL=groups.js.map