import { MEDIAN_OF } from "./stage.js";
import { formatDuration } from "./time.js";
export function spanStatistics(span, snap) {
    const key = MEDIAN_OF[span.kind];
    if (span.historyKey === undefined) {
        return { median: key ? snap.medians[key] : 0, p90: key ? snap.p90[key] : 0 };
    }
    const cohort = span.stageHistory;
    const matches = cohort?.definitionVerified === true &&
        cohort.stage === key &&
        cohort.key === JSON.stringify([span.historyKey, span.kind]);
    return { median: matches ? cohort.medianSeconds : 0, p90: matches ? cohort.p90Seconds : 0 };
}
export function forecastCalibration(span, snap, kind) {
    if (span?.historyKey === undefined && snap.stageHistory === undefined) {
        return legacyCalibration(snap, kind);
    }
    const evidence = comparableCalibration(span, kind);
    const state = evidence?.state ?? "uncalibrated";
    const facts = [
        [
            "Calibration",
            evidence && evidence.sampleCount > 0
                ? `${evidence.factor.toFixed(2)}× remaining time from ${evidence.sampleCount} replay samples`
                : "No comparable replay samples; the original fallback estimate is used",
        ],
    ];
    if (evidence && evidence.sampleCount > 0 && evidence.errorBandSeconds !== null) {
        facts.push(...replayFacts(evidence.errorBandSeconds));
    }
    return {
        state: state === "calibrated"
            ? "calibrated estimate"
            : state === "low-sample"
                ? "estimate · limited history"
                : state === "stale"
                    ? "estimate · stale history"
                    : "uncalibrated estimate",
        facts,
        hint: span?.workflow
            ? "Uses comparable completed jobs and replay evidence for this workflow definition."
            : "Uses comparable observed jobs or a fallback duration; missing dependency evidence limits accuracy.",
    };
}
function replayFacts(bandSeconds) {
    return [
        [
            "In replays",
            `9 in 10 past runs at this point landed within ${formatDuration(bandSeconds * 1000)} of this kind of estimate`,
        ],
    ];
}
function comparableCalibration(span, kind) {
    const calibrated = kind === "checks" || kind === "queue";
    return calibrated && span?.calibration?.cohortKey === span?.historyKey
        ? span?.calibration
        : undefined;
}
function legacyCalibration(snap, kind) {
    const band = kind === "checks" || kind === "queue" ? snap.etaBand[kind] : 0;
    return {
        state: "estimate",
        facts: band > 0 ? replayFacts(band) : [],
        hint: "Worked out from each job’s typical time in workflow order, after any queue entries ahead.",
    };
}
//# sourceMappingURL=span-statistics.js.map