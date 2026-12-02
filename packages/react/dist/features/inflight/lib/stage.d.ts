import type { Outcome, StageKind, StageMedians } from "../model.js";
export declare const STAGE_LABEL: Record<StageKind, string>;
export declare const STAGE_FILL: Record<StageKind, string>;
export declare const STAGE_INK: Record<StageKind, string>;
export declare const OUTCOME_LABEL: Record<Outcome, string>;
export declare const MEDIAN_OF: Partial<Record<StageKind, keyof StageMedians>>;
export declare const stackColor: (hue: number) => string;
/** The required check that only reports the other jobs' verdicts; it never says where a run broke. */
export declare const GATE_JOB = "quality-gate";
//# sourceMappingURL=stage.d.ts.map