import { declaredGroups, visibleGroups } from "./flow-groups.js";
import { acyclic, graphEdges, layersOf, reduce } from "./flow-graph.js";
import { flowNode } from "./flow-nodes.js";
import { layoutFlow } from "./flow-layout.js";
import { hasText } from "./text.js";
import { ms } from "./time.js";
import { remainingFor } from "./flow-statistics.js";
export const UNKNOWN_JOB_MS = 60_000;
export function progressOf(flow) {
    const by = (s) => {
        const wanted = new Set(s);
        return flow.nodes.filter((n) => wanted.has(n.status));
    };
    const running = by(["running", "queued"]);
    const left = by(["pending"]);
    const failed = by(["failure"]);
    return {
        done: by(["success", "cancelled"]).length,
        running: running.length,
        left: left.length,
        failed: failed.length,
        total: flow.nodes.length,
        runningNames: running.map((n) => n.label),
        leftNames: left.map((n) => n.label),
        failedNames: failed.map((n) => n.label),
    };
}
export function estimateEnd(flow, now) {
    const finish = new Map();
    const overrunning = [];
    const parents = (id) => flow.edges.flatMap((e) => (e.to === id ? [e.from] : []));
    const ordered = flow.nodes.toSorted((a, b) => a.layer - b.layer);
    for (const n of ordered) {
        const usual = n.usual !== null ? n.usual * 1000 : UNKNOWN_JOB_MS;
        if (n.end !== null) {
            finish.set(n.id, n.end);
        }
        else if (n.start !== null) {
            // Each running job finishes on its own history; the node ends with the last of them.
            const ends = n.jobs.map((j, i) => hasText(j.end) ? ms(j.end) : now + remainingFor(n.jobHistory[i] ?? [], now - ms(j.start)));
            if (n.usual !== null && n.start + usual < now) {
                overrunning.push(n.label);
            }
            finish.set(n.id, Math.max(now, ...ends));
        }
        else {
            const ready = Math.max(now, ...parents(n.id).map((p) => finish.get(p) ?? now));
            finish.set(n.id, ready + usual);
        }
    }
    return { end: Math.max(now, ...finish.values()), overrunning };
}
export function buildFlow(span, workflow, jobDurations, now) {
    // Source-backed runs only borrow their own definition and comparable history.
    workflow = span.workflow === undefined ? workflow : (span.workflow ?? []);
    jobDurations = span.jobHistory ?? (span.historyKey !== undefined ? {} : jobDurations);
    const declared = declaredGroups(span, workflow);
    if (!declared) {
        return buildFlow({ ...span, workflow: null }, [], jobDurations, now);
    }
    const { groups, alias, basesOf } = declared;
    const visible = visibleGroups(span, groups, basesOf, jobDurations);
    const edges = graphEdges(visible, alias);
    if (!acyclic(visible, edges)) {
        return buildFlow({ ...span, workflow: null }, [], jobDurations, now);
    }
    const reduced = reduce(edges);
    const layer = layersOf(visible, reduced);
    const nodes = visible.map((group) => flowNode(group, { span, jobDurations, basesOf, layer }));
    return layoutFlow(nodes, reduced, now);
}
export { remainingFor, typicalOf } from "./flow-statistics.js";
//# sourceMappingURL=flow.js.map