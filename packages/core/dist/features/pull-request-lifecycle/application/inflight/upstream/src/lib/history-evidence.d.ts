import type { StageMedians } from "../model.js";
export interface ForecastCalibration {
    cohortKey: string | null;
    factor: number;
    sampleCount: number;
    errorBandSeconds: number | null;
    state: "uncalibrated" | "low-sample" | "calibrated" | "stale";
    observedAt: string;
}
export interface StageHistoryCohort {
    key: string;
    stage: keyof StageMedians;
    definitionVerified: boolean;
    sampleCount: number;
    medianSeconds: number;
    p90Seconds: number;
    executionIds: string[];
}
export interface StageHistoryEvidence {
    windowStart: string | null;
    windowEnd: string | null;
    observedAt: string | null;
    coverage: "complete" | "partial" | "unavailable";
    cohorts: StageHistoryCohort[];
    stale: boolean;
}
//# sourceMappingURL=history-evidence.d.ts.map