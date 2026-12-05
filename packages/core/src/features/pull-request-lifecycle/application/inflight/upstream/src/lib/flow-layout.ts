import type { Flow, FlowNode } from "./flow-types.js";

function finish(node: FlowNode, now: number): number {
  return node.end ?? (node.start !== null ? now : -1);
}

function orderLayers(nodes: FlowNode[], reduced: Array<[string, string]>): number {
  const byId = new Map(nodes.map((n) => [n.id, n]));

  // Order each layer by where its parents sit, so edges run as straight as they can.
  const layers = Math.max(0, ...nodes.map((n) => n.layer)) + 1;
  for (let l = 0; l < layers; l++) {
    const inLayer = nodes.filter((n) => n.layer === l);
    const weight = (n: FlowNode) => {
      const ps = reduced.flatMap(([a, b]) => (b === n.id ? [byId.get(a)!.order] : []));
      return ps.length ? ps.reduce((x, y) => x + y, 0) / ps.length : 0;
    };
    inLayer
      .toSorted((a, b) => weight(a) - weight(b) || a.label.localeCompare(b.label))
      .forEach((n, i) => (n.order = i));
  }

  return layers;
}

function markCritical(
  nodes: FlowNode[],
  reduced: Array<[string, string]>,
  now: number,
): Set<string> {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const finishOf = (n: FlowNode) => finish(n, now);
  let cur = nodes.toSorted((a, b) => finishOf(b) - finishOf(a))[0];
  const criticalEdges = new Set<string>();
  while (cur && cur.start !== null) {
    cur.critical = true;
    const parents = reduced.flatMap(([a, b]) => {
      const p = b === cur!.id ? byId.get(a)! : null;
      return p && p.start !== null ? [p] : [];
    });
    const prev = parents.toSorted((a, b) => finishOf(b) - finishOf(a))[0];
    if (!prev) {
      break;
    }
    criticalEdges.add(`${prev.id}>${cur.id}`);
    cur = prev;
  }

  return criticalEdges;
}

function holdingNode(nodes: FlowNode[], now: number): FlowNode | null {
  const finishOf = (node: FlowNode) => finish(node, now);
  const live = nodes.filter((n) => n.status === "running" || n.status === "queued");
  const holding = live.length
    ? live.toSorted((a, b) => (a.start ?? now) - (b.start ?? now))[0]
    : ([...nodes]
        .filter((n) => n.start !== null)
        .toSorted((a, b) => finishOf(b) - (b.start ?? 0) - (finishOf(a) - (a.start ?? 0)))[0] ??
      null);
  return holding ?? null;
}

export function layoutFlow(nodes: FlowNode[], reduced: Array<[string, string]>, now: number): Flow {
  const layers = orderLayers(nodes, reduced);
  const criticalEdges = markCritical(nodes, reduced, now);
  return {
    nodes,
    edges: reduced.map(([from, to]) => ({
      from,
      to,
      critical: criticalEdges.has(`${from}>${to}`),
    })),
    layers,
    holdingUp: holdingNode(nodes, now),
    ran: nodes.filter((n) => n.jobs.length).length,
    total: nodes.length,
  };
}
