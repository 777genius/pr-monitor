import type { Group } from "./flow-types.js";
export declare function reduce(edges: Array<[string, string]>): Array<[string, string]>;
export declare function graphEdges(visible: Group[], alias: Map<string, Group>): Array<[string, string]>;
export declare function acyclic(visible: Group[], raw: Array<[string, string]>): boolean;
export declare function layersOf(visible: Group[], reduced: Array<[string, string]>): Map<string, number>;
//# sourceMappingURL=flow-graph.d.ts.map