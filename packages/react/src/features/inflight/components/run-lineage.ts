import type { Flow } from "../lib/flow.js";
import { hasText } from "../lib/values.js";

export function graphLineage(flow: Flow, focus: string | null): Set<string> | null {
  if (!hasText(focus)) {
    return null;
  }
  const keep = new Set([focus]);
  const walk = (id: string, dir: "up" | "down") => {
    for (const e of flow.edges) {
      const next = dir === "up" ? (e.to === id ? e.from : null) : e.from === id ? e.to : null;
      if (hasText(next) && !keep.has(next)) {
        keep.add(next);
        walk(next, dir);
      }
    }
  };
  walk(focus, "up");
  walk(focus, "down");
  return keep;
}

export function failedAncestors(flow: Flow, id: string): string[] {
  const seen = new Set<string>();
  const stack = flow.edges.flatMap((e) => (e.to === id ? [e.from] : []));
  while (stack.length) {
    const p = stack.pop()!;
    if (seen.has(p)) {
      continue;
    }
    seen.add(p);
    stack.push(...flow.edges.flatMap((e) => (e.to === p ? [e.from] : [])));
  }
  return flow.nodes.flatMap((x) => (seen.has(x.id) && x.status === "failure" ? [x.label] : []));
}
