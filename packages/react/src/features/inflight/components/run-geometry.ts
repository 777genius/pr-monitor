import type { FlowNode } from "../lib/flow.js";

export const NODE_W = 228;
export const NODE_H = 64;
export const GAP_X = 64;
export const GAP_Y = 14;
export const PAD = 24;

export function nodeDuration(n: FlowNode, now: number): number | null {
  if (n.start === null) {
    return null;
  }
  return (n.end ?? now) - n.start;
}
