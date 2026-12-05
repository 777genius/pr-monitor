import { GATE_JOB } from "./stage.js";
import { ms } from "./time.js";
export const runningSpan = (pr) => pr.spans.find((s) => s.current !== false &&
    s.end === null &&
    (s.outcome === "running" || s.outcome === "queued") &&
    s.kind !== "ready" &&
    (pr.state !== "merged" || s.kind === "verify" || s.kind === "deploy"));
export const MASTER_RUN_GRACE_MS = 60 * 60_000;
export const awaitingMasterRun = (pr, now) => pr.state === "merged" &&
    pr.mergedAt !== null &&
    now - ms(pr.mergedAt) < MASTER_RUN_GRACE_MS &&
    !pr.spans.some((s) => s.kind === "verify" || s.kind === "deploy");
export const lastSpanOf = (pr, kinds) => {
    const wanted = new Set(kinds);
    return pr.spans.findLast((s) => wanted.has(s.kind));
};
export const shortJob = (name) => name.replace(/\s*\(.*$/, "");
export const failedLanes = (span) => (span?.lanes ?? []).flatMap((l) => l.outcome === "failure" && l.name !== GATE_JOB ? [l.name.split(" / ").at(-1)] : []);
//# sourceMappingURL=span-selection.js.map