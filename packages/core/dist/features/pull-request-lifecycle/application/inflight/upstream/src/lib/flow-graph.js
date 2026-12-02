export function reduce(edges) {
    const out = new Map();
    for (const [a, b] of edges) {
        out.set(a, (out.get(a) ?? new Set()).add(b));
    }
    const reachable = (from, to, skip) => {
        const stack = [...(out.get(from) ?? [])].filter((n) => n !== skip);
        const seen = new Set();
        while (stack.length) {
            const n = stack.pop();
            if (n === to) {
                return true;
            }
            if (seen.has(n)) {
                continue;
            }
            seen.add(n);
            stack.push(...(out.get(n) ?? []));
        }
        return false;
    };
    return edges.filter(([a, b]) => !reachable(a, b, b));
}
export function graphEdges(visible, alias) {
    const ids = new Set(visible.map((g) => g.id));
    const parentsOf = (g, seen = new Set()) => g.needs.flatMap((n) => {
        const target = alias.get(n);
        if (!target || seen.has(target.id)) {
            return [];
        }
        seen.add(target.id);
        return ids.has(target.id) ? [target.id] : parentsOf(target, seen);
    });
    return visible.flatMap((g) => [...new Set(parentsOf(g))].map((p) => [p, g.id]));
}
export function acyclic(visible, raw) {
    const indegree = new Map(visible.map((g) => [g.id, 0]));
    const successors = new Map();
    for (const [from, to] of raw) {
        indegree.set(to, (indegree.get(to) ?? 0) + 1);
        const next = successors.get(from) ?? [];
        next.push(to);
        successors.set(from, next);
    }
    const roots = [...indegree].filter(([, count]) => count === 0).map(([id]) => id);
    let visited = 0;
    for (let index = 0; index < roots.length; index++) {
        visited++;
        for (const next of successors.get(roots[index]) ?? []) {
            const count = (indegree.get(next) ?? 1) - 1;
            indegree.set(next, count);
            if (count === 0) {
                roots.push(next);
            }
        }
    }
    return visited === visible.length;
}
export function layersOf(visible, reduced) {
    const layer = new Map();
    const depth = (id) => {
        if (layer.has(id)) {
            return layer.get(id);
        }
        const ps = reduced.flatMap(([a, b]) => (b === id ? [a] : []));
        const d = ps.length ? Math.max(...ps.map(depth)) + 1 : 0;
        layer.set(id, d);
        return d;
    };
    visible.forEach((g) => depth(g.id));
    return layer;
}
//# sourceMappingURL=flow-graph.js.map