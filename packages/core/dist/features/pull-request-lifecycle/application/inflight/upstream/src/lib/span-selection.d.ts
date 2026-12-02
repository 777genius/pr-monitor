import type { Pr, Span, StageKind } from "../model.js";
export declare const runningSpan: (pr: Pr) => Span | undefined;
export declare const MASTER_RUN_GRACE_MS: number;
export declare const awaitingMasterRun: (pr: Pr, now: number) => boolean;
export declare const lastSpanOf: (pr: Pr, kinds: StageKind[]) => Span | undefined;
export declare const shortJob: (name: string) => string;
export declare const failedLanes: (span: Span | undefined) => string[];
//# sourceMappingURL=span-selection.d.ts.map