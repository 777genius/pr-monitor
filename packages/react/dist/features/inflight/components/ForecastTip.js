import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { runningSpan } from "../lib/derive.js";
import { STAGE_PHRASE } from "../lib/explain.js";
import { MEDIAN_OF, STAGE_LABEL } from "../lib/stage.js";
import { formatDuration, formatEta, ms } from "../lib/time.js";
import { hasNonZeroNumber } from "../lib/values.js";
import { Tip } from "./Tip.js";
import { runProgressSections } from "./run-progress.js";
import { forecastCalibration, spanStatistics } from "../lib/span-statistics.js";
function forecastLead(live, first, snap, now) {
    const key = live ? MEDIAN_OF[live.kind] : undefined;
    let lead = live
        ? null
        : "Waiting in the merge queue: it builds once a slot frees up, then merges in queue order.";
    if (live && key) {
        const statistics = spanStatistics(live, snap);
        const took = formatDuration(now - ms(live.start));
        const usual = formatDuration(statistics.median * 1000);
        const slow = formatDuration(statistics.p90 * 1000);
        lead =
            first.overdue && (live.historyKey === undefined || statistics.p90 > 0) ? (_jsxs("span", { className: "tone-attention", children: ["Running slow. ", STAGE_PHRASE[live.kind], " has taken ", took, "; 9 in 10 finish within ", slow, ", and it usually takes ", usual, "."] })) : statistics.median > 0 ? (`${STAGE_PHRASE[live.kind]} has taken ${took} so far; it usually takes ${usual}.`) : (`${STAGE_PHRASE[live.kind]} has taken ${took} so far; no comparable stage history is available.`);
    }
    return lead;
}
function forecastFacts(forecast, now, calibration) {
    return [
        // The title already says when it is live; the steps before it are what the list adds.
        ...forecast.segments.flatMap((s) => hasNonZeroNumber(forecast.landsAt) && s.end === forecast.landsAt
            ? []
            : [[PROJECTED[s.kind] ?? STAGE_LABEL[s.kind], formatEta(s.end, now)]]),
        ...calibration.facts,
    ];
}
const PROJECTED = {
    checks: "Checks finish",
    queue: "Merges",
    verify: "Master build done",
    deploy: "Live",
};
/** The dashed part: what is running, whether it is slow, what it is waiting on, and when each step should land. */
export function ForecastTip({ forecast, pr, snap, now, }) {
    const first = forecast.segments[0];
    if (!first) {
        return _jsx(Tip, { title: "No forecast available" });
    }
    const live = runningSpan(pr);
    const calibration = forecastCalibration(live, snap, first.kind);
    const lead = forecastLead(live, first, snap, now);
    const progress = hasNonZeroNumber(live?.lanes?.length)
        ? runProgressSections(live, snap, now)
        : [];
    return (_jsx(Tip
    // On a running stage's own pill, the key says what that pill is; on the dashes, what the dashes are.
    , { 
        // On a running stage's own pill, the key says what that pill is; on the dashes, what the dashes are.
        mark: live && !first.overdue
            ? { kind: "stage", stage: live.kind, outcome: "running" }
            : { kind: "projection", stage: first.kind, overdue: first.overdue }, title: hasNonZeroNumber(forecast.landsAt)
            ? `Live ${formatEta(forecast.landsAt, now)}`
            : `Checks done ${formatEta(first.end, now)}`, tone: first.overdue
            ? "var(--attention)"
            : hasNonZeroNumber(forecast.landsAt)
                ? "var(--ship)"
                : undefined, state: first.overdue ? "slower than usual" : calibration.state, lead: lead, facts: forecastFacts(forecast, now, calibration), wide: true, sections: progress, hint: calibration.hint }));
}
//# sourceMappingURL=ForecastTip.js.map