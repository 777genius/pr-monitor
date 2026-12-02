import type { Lane, Outcome } from "../model.js";
export type NodeStatus = Outcome | "pending";
export interface FlowNode {
    id: string;
    label: string;
    status: NodeStatus;
    jobs: Lane[];
    failed: Lane[];
    start: number | null;
    end: number | null;
    /** Typical seconds of the slowest job in this node across recent green runs. */
    usual: number | null;
    /** Past green durations, in seconds, for each of this node's jobs (same order as jobs), and for the node as a whole. */
    jobHistory: number[][];
    history: number[];
    layer: number;
    order: number;
    critical: boolean;
}
export interface FlowEdge {
    from: string;
    to: string;
    critical: boolean;
}
export interface Flow {
    nodes: FlowNode[];
    edges: FlowEdge[];
    layers: number;
    /** The job the run is waiting on right now, or the one that took longest. */
    holdingUp: FlowNode | null;
    ran: number;
    total: number;
}
export interface Group {
    id: string;
    label: string;
    needs: string[];
    gated: boolean;
    jobs: Lane[];
}
export interface Progress {
    done: number;
    running: number;
    left: number;
    failed: number;
    total: number;
    runningNames: string[];
    leftNames: string[];
    failedNames: string[];
}
export interface Estimate {
    end: number;
    /** Jobs running longer than they usually take; the estimate behind them is a floor, not a promise. */
    overrunning: string[];
}
//# sourceMappingURL=flow-types.d.ts.map