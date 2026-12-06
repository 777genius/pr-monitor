import { matchScore } from "./flow-matching.js";
function assignLanes(span, groups, basesOf) {
    const declared = [...groups];
    for (const [index, lane] of (span.lanes ?? []).entries()) {
        let best = null;
        let score = 0;
        let ambiguous = false;
        for (const g of declared) {
            const s = matchScore(lane.name, basesOf.get(g.id));
            if (s > score) {
                [best, score] = [g, s];
                ambiguous = false;
            }
            else if (s > 0 && s === score) {
                ambiguous = true;
            }
        }
        if (best && !ambiguous) {
            best.jobs.push(lane);
        }
        else {
            let id = `job:${lane.id ?? lane.name}:${index}`;
            while (groups.some((g) => g.id === id)) {
                id += ":";
            }
            groups.push({ id, label: lane.name, needs: [], gated: false, jobs: [lane] });
        }
    }
}
export function declaredGroups(span, workflow) {
    const groups = [];
    const alias = new Map();
    for (const def of workflow) {
        // Duplicate definition IDs cannot establish a unique graph.
        if (alias.has(def.id)) {
            return null;
        }
        // Legacy Inflight definitions describe presentation groups by label.
        // Run-specific definitions retain distinct job identities.
        const legacyGroup = span.workflow === undefined ? groups.find((g) => g.label === def.label) : undefined;
        if (legacyGroup) {
            legacyGroup.needs = [...new Set([...legacyGroup.needs, ...def.needs])];
            alias.set(def.id, legacyGroup);
        }
        else {
            const g = {
                id: def.id,
                label: def.label,
                needs: [...new Set(def.needs)],
                gated: def.gated,
                jobs: [],
            };
            groups.push(g);
            alias.set(def.id, g);
        }
    }
    const basesOf = new Map(groups.map((g) => [
        g.id,
        [...new Set([g.label, ...workflow.flatMap((d) => (alias.get(d.id) === g ? d.bases : []))])],
    ]));
    assignLanes(span, groups, basesOf);
    return { groups, alias, basesOf };
}
export function visibleGroups(span, groups, basesOf, jobDurations) {
    const running = span.end === null;
    const skipped = span.skipped ?? [];
    const wasSkipped = (group) => skipped.some((name) => matchScore(name, basesOf.get(group.id) ?? [group.label]) > 0);
    const ranHere = (group) => Object.keys(jobDurations).some((key) => key.startsWith(`${span.kind}:`) &&
        matchScore(key.slice(span.kind.length + 1), basesOf.get(group.id) ?? [group.label]) > 0);
    return groups.filter((group) => group.jobs.length > 0 || (running && !group.gated && !wasSkipped(group) && ranHere(group)));
}
//# sourceMappingURL=flow-groups.js.map