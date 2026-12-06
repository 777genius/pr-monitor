import type { FlowNode } from "../lib/flow.js";
import type { Snapshot, Span } from "../model.js";
export declare function SpanTip({ span, snap, now }: {
    span: Span;
    snap: Snapshot;
    now: number;
}): import("react").JSX.Element;
export declare function NodeTip({ node, upstreamFailed, now, }: {
    node: FlowNode;
    upstreamFailed: string[];
    now: number;
}): import("react").JSX.Element;
//# sourceMappingURL=RunTips.d.ts.map