export const STAGE_LABEL = {
    local: "Local",
    checks: "Checks",
    ready: "Ready, not queued",
    queue: "Queue",
    verify: "Build",
    deploy: "Deploy",
};
export const STAGE_FILL = {
    local: "var(--stage-local)",
    checks: "var(--stage-checks)",
    ready: "var(--stage-ready)",
    queue: "var(--stage-queue)",
    verify: "var(--stage-verify)",
    deploy: "var(--stage-deploy)",
};
export const STAGE_INK = {
    local: "var(--text-3)",
    checks: "var(--text-2)",
    ready: "var(--pr-open)",
    queue: "var(--queue)",
    verify: "var(--build)",
    deploy: "var(--ship)",
};
export const OUTCOME_LABEL = {
    success: "passed",
    failure: "failed",
    cancelled: "cancelled",
    running: "running",
    queued: "waiting for a runner",
};
export const MEDIAN_OF = {
    checks: "checks",
    queue: "queue",
    verify: "verify",
    deploy: "deploy",
};
export const stackColor = (hue) => `hsl(${hue} 70% 68%)`;
/** The required check that only reports the other jobs' verdicts; it never says where a run broke. */
export const GATE_JOB = "quality-gate";
//# sourceMappingURL=stage.js.map