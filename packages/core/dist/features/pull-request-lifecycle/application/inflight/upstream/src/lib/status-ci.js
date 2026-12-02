import { failedLanes, shortJob } from "./span-selection.js";
import { formatDuration, formatIn, ms } from "./time.js";
const ordinal = (n) => n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`;
export function queueStatus(pr, context) {
    const { forecast: f, ahead, eta } = context;
    const pos = pr.queue?.position;
    // GitHub's entry state is the truth: QUEUED has no build yet, MERGEABLE built green and waits for the entries ahead.
    const state = pr.queue?.state;
    const fact = state === "QUEUED"
        ? "waiting for a build slot"
        : state === "MERGEABLE"
            ? typeof ahead === "number" && ahead !== 0 && !Number.isNaN(ahead)
                ? `built green, merges after #${ahead}`
                : pos === 1
                    ? f.segments[0]?.kind === "queue"
                        ? "built green, merging"
                        : "built green, ready to merge"
                    : typeof pos === "number" && pos > 1
                        ? "built green, waiting for entries ahead"
                        : "built green, queue order unavailable"
            : state === "UNMERGEABLE"
                ? "can't merge, conflicts or failed checks"
                : f.overdueBy
                    ? `build running long, ${eta ?? "no estimate"}`
                    : eta;
    return {
        kind: "queued",
        text: typeof pos === "number" && pos !== 0 && !Number.isNaN(pos)
            ? `${ordinal(pos)} in queue`
            : "In queue",
        fact,
        next: eta,
        tone: f.overdueBy ? "attention" : "queue",
    };
}
function runningChecks(pr, context, independentFailure) {
    const { live, forecast: f, now } = context;
    const since = (iso) => formatDuration(now - ms(iso));
    if (live?.kind === "checks" &&
        !independentFailure &&
        !((pr.checkFailureNames?.length ?? 0) > 0)) {
        const end = f.segments[0]?.end;
        return {
            kind: "checks",
            text: "Checks running",
            fact: f.overdueBy
                ? `${formatDuration(f.overdueBy)} over usual`
                : typeof end === "number" && end !== 0 && !Number.isNaN(end)
                    ? `done ${formatIn(end, now)}`
                    : since(live.start),
            next: typeof end === "number" && end !== 0 && !Number.isNaN(end)
                ? `done ${formatIn(end, now)}`
                : null,
            tone: f.overdueBy ? "attention" : "neutral",
        };
    }
    return null;
}
function failureStatus(pr, lastCi, agentOn) {
    const lanes = [
        ...new Set([...failedLanes(lastCi).map(shortJob), ...(pr.checkFailureNames ?? [])]),
    ];
    const where = lanes.length
        ? lanes.slice(0, 2).join(", ") + (lanes.length > 2 ? ` +${lanes.length - 2}` : "")
        : "see the run";
    return {
        kind: lastCi?.kind === "queue" ? "ejected" : "failed",
        text: lastCi?.kind === "queue" ? "Ejected" : "Failed",
        fact: where,
        next: agentOn ? "agent fixing" : `${lanes[0] ?? "the run"} needs a fix`,
        tone: agentOn ? "neutral" : "danger",
    };
}
export function ciStatus(pr, context) {
    const { agentOn } = context;
    const independentFailure = pr.spans.findLast((span) => span.current === true && span.kind === "checks" && span.outcome === "failure");
    const running = runningChecks(pr, context, independentFailure);
    if (running) {
        return running;
    }
    const lastCi = independentFailure ??
        pr.spans.findLast((s) => s.current !== false && (s.kind === "checks" || s.kind === "queue"));
    if (lastCi?.outcome === "failure" || (pr.checkFailureNames?.length ?? 0) > 0) {
        return failureStatus(pr, lastCi, context.agentOn);
    }
    if (pr.checkPending === true) {
        return {
            kind: "checks",
            text: "Checks pending",
            fact: "commit checks are pending",
            next: null,
            tone: "neutral",
        };
    }
    if (pr.isDraft &&
        lastCi?.outcome === "success" &&
        (!pr.evidenceCoverage || pr.evidenceCoverage.checks === "complete")) {
        return {
            kind: "draft",
            text: "Draft",
            fact: "checks green, still a draft",
            next: agentOn ? "agent working" : "mark ready",
            tone: "neutral",
        };
    }
    return null;
}
//# sourceMappingURL=status-ci.js.map