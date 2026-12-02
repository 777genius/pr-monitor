import type { Row, Group, GroupBy, OrderBy } from "./derive-types.js";
export declare function keepStacksTogether(sorted: Row[]): Row[];
export declare const GROUP_LABEL: Record<GroupBy, string>;
export declare const ORDER_LABEL: Record<OrderBy, string>;
export declare const lastActivity: (r: Row) => number;
export declare const isHistory: (r: Row) => boolean;
export declare const PIPELINE: Map<import("./derive-types.js").SectionKey, number>;
export declare function comparator(order: OrderBy): (a: Row, b: Row) => number;
export declare const sorted: (rows: Row[], order: OrderBy) => Row[];
export declare function stageGroups(rows: Row[], now: number, order: OrderBy): Group[];
export declare function conversationGroups(rows: Row[], order: OrderBy): Group[];
export declare function groupRows(rows: Row[], now: number, group: GroupBy, order: OrderBy): Group[];
//# sourceMappingURL=groups.d.ts.map