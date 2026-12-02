import type { Snapshot, Span, StageKind, WorkflowJob } from "../model.js";
export declare const BACKTEST_CUTS: number[];
export type CalibratedStage = Extract<StageKind, "checks" | "queue">;
export declare const CALIBRATED_STAGES: CalibratedStage[];
/** A finished run as it looked at `at`: later jobs not yet started, running ones not yet finished. */
export declare function asOf(span: Span, at: number): Span;
export interface Sample {
    kind: CalibratedStage;
    cut: number;
    at: number;
    estimated: number;
    actual: number;
    executionId?: string;
    cohortKey?: string;
}
/** Every finished green run replayed at each cut, with what the engine would have said and what happened. */
export declare function samples(snap: Pick<Snapshot, "prs" | "workflow" | "jobDurations">): Sample[];
export declare function samplesForSpans(spans: readonly Span[], workflow: WorkflowJob[], jobDurations: Record<string, number[]>): Sample[];
/** The factor that makes "time left" unbiased: median of actual over estimated remaining time, per stage. */
export declare function calibration(all: Sample[]): Record<CalibratedStage, number>;
/** After calibration, the error nine runs in ten stayed within, so an ETA can say how sure it is. */
export declare function errorBand(all: Sample[], k: Record<CalibratedStage, number>): Record<CalibratedStage, number>;
//# sourceMappingURL=backtest.d.ts.map