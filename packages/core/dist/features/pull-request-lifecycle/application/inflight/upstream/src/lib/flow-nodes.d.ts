import type { Span } from "../model.js";
import type { FlowNode, Group } from "./flow-types.js";
export interface NodeContext {
    span: Span;
    jobDurations: Record<string, number[]>;
    basesOf: Map<string, string[]>;
    layer: Map<string, number>;
}
export declare function flowNode(g: Group, context: NodeContext): FlowNode;
//# sourceMappingURL=flow-nodes.d.ts.map