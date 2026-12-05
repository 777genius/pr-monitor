import { useMemo } from "react";
import type { Flow } from "../lib/flow.js";
import { RunNode } from "./RunNode.js";
import { NODE_W, NODE_H, GAP_X, GAP_Y, PAD } from "./run-geometry.js";
import { failedAncestors, graphLineage } from "./run-lineage.js";

function RunEdges({
  flow,
  pos,
  width,
  height,
  lineage,
}: {
  flow: Flow;
  pos: Map<string, { x: number; y: number }>;
  width: number;
  height: number;
  lineage: Set<string> | null;
}) {
  return (
    <svg className="edges" width={width} height={height} aria-hidden="true">
      {flow.edges.map((e) => {
        const a = pos.get(e.from)!;
        const b = pos.get(e.to)!;
        const x1 = a.x + NODE_W;
        const y1 = a.y + NODE_H / 2;
        const x2 = b.x;
        const y2 = b.y + NODE_H / 2;
        const mid = (x1 + x2) / 2;
        return (
          <path
            key={`${e.from}-${e.to}`}
            className={`${e.critical ? "critical" : ""}${lineage && !(lineage.has(e.from) && lineage.has(e.to)) ? " dim" : ""}${lineage && lineage.has(e.from) && lineage.has(e.to) ? " lit" : ""}`}
            d={`M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`}
          />
        );
      })}
    </svg>
  );
}

export function RunGraph({
  flow,
  now,
  focus,
  onFocus,
}: {
  flow: Flow;
  now: number;
  focus: string | null;
  onFocus: (id: string | null) => void;
}) {
  const lineage = useMemo(() => graphLineage(flow, focus), [focus, flow]);
  const pos = new Map(
    flow.nodes.map((n) => [
      n.id,
      { x: PAD + n.layer * (NODE_W + GAP_X), y: PAD + n.order * (NODE_H + GAP_Y) },
    ]),
  );
  const width = PAD * 2 + flow.layers * NODE_W + Math.max(0, flow.layers - 1) * GAP_X;
  const height = PAD * 2 + Math.max(0, ...flow.nodes.map((n) => n.order + 1)) * (NODE_H + GAP_Y);
  return (
    <div className="sheet-body">
      <div className="graph" style={{ width, height }}>
        <RunEdges flow={flow} pos={pos} width={width} height={height} lineage={lineage} />
        {flow.nodes.map((n) => (
          <RunNode
            key={n.id}
            n={n}
            now={now}
            x={pos.get(n.id)!.x}
            y={pos.get(n.id)!.y}
            upstreamFailed={failedAncestors(flow, n.id)}
            dim={Boolean(lineage && !lineage.has(n.id))}
            onFocus={onFocus}
          />
        ))}
      </div>
    </div>
  );
}
