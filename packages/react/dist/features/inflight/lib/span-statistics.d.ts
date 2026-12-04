import type { Snapshot, Span, StageKind } from "../model.js";
export declare function spanStatistics(span: Span, snap: Snapshot): {
    median: number;
    p90: number;
};
export declare function forecastCalibration(span: Span | undefined, snap: Snapshot, kind: StageKind): {
    state: string;
    facts: [string, string][];
    hint: string;
};
//# sourceMappingURL=span-statistics.d.ts.map