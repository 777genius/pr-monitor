import { hasText } from "./text.js";
import { lastSpanOf, awaitingMasterRun } from "./span-selection.js";
import { formatClock, formatDuration, ms } from "./time.js";
function reportedDeploymentStatus(pr) {
    const production = pr.productionEvidence;
    const built = pr.spans.some((span) => span.kind === "verify" && span.current === true && span.outcome === "success");
    const report = production
        ? pr.deploymentReports
            ?.filter((item) => item.environment === production.environment)
            .toSorted((a, b) => (b.at ?? "").localeCompare(a.at ?? "") || b.id - a.id)[0]
        : undefined;
    const deployed = pr.spans.some((span) => span.kind === "deploy" &&
        span.current === true &&
        span.outcome === "success" &&
        hasText(span.end));
    if (report?.state === "success" || deployed) {
        return {
            kind: "merged",
            text: report?.state === "success" ? "Deployment reported" : "Deployment completed",
            fact: production?.state === "different-commit"
                ? "selected target reports a different commit"
                : "Deployment completed; live state unknown",
            next: null,
            tone: "muted",
        };
    }
    if (production?.state === "different-commit") {
        return {
            kind: "merged",
            text: "Merged",
            fact: "selected target reports a different commit",
            next: null,
            tone: "muted",
        };
    }
    return {
        kind: "merged",
        text: "Merged",
        fact: built
            ? "build observed; production evidence unavailable"
            : "production evidence unavailable",
        next: null,
        tone: "muted",
    };
}
function failedDeploymentStatus(pr) {
    const failed = pr.spans.findLast((span) => span.kind === "deploy" && span.current === true && span.outcome === "failure");
    return failed
        ? {
            kind: "failed",
            text: "Deployment failed",
            fact: failed.label,
            next: "check deployment",
            tone: "danger",
        }
        : null;
}
function partialProductionStatus(pr, context) {
    const production = pr.productionEvidence;
    const { live } = context;
    if (production?.state === "unhealthy") {
        return {
            kind: "merged",
            text: "Health degraded",
            fact: "selected target reports this commit; unhealthy",
            next: null,
            tone: "attention",
        };
    }
    const deployFailed = failedDeploymentStatus(pr);
    if (deployFailed) {
        return deployFailed;
    }
    const failed = pr.spans.findLast((span) => span.kind === "verify" && span.current === true && span.outcome === "failure");
    const reportedFailure = pr.workflowReports?.find((run) => run.kind === "verify" &&
        run.status === "completed" &&
        ["failure", "timed_out", "startup_failure"].includes(run.conclusion ?? ""));
    if (failed || reportedFailure) {
        return {
            kind: "failed",
            text: "Default-branch CI failed",
            fact: failed?.label ?? reportedFailure?.label ?? null,
            next: "fix default-branch CI",
            tone: "danger",
        };
    }
    if (live?.kind === "deploy") {
        return {
            kind: "deploying",
            text: "Deploying",
            fact: "selected deployment; live state unverified",
            next: null,
            tone: "ship",
        };
    }
    if (live?.kind === "verify") {
        return {
            kind: "building",
            text: "Building",
            fact: "default-branch CI; deployment unknown",
            next: null,
            tone: "ship",
        };
    }
    return reportedDeploymentStatus(pr);
}
function activeMasterStatus(pr, context) {
    const { live, eta } = context;
    const deploy = lastSpanOf(pr, ["deploy"]);
    if (deploy?.outcome === "success" && hasText(deploy.end)) {
        return {
            kind: "live",
            text: "Live",
            fact: formatClock(ms(deploy.end)),
            next: null,
            tone: "ship",
        };
    }
    if (live?.kind === "deploy") {
        return { kind: "deploying", text: "Deploying", fact: eta, next: eta, tone: "ship" };
    }
    if (live?.kind === "verify") {
        // Name the job master is on, so "Building" says what it is building; the bar calls this stage "Build" too.
        const step = live.lanes
            ?.flatMap((l) => (hasText(l.end) ? [] : [l.name.split(" / ").at(-1)]))
            .at(-1);
        return {
            kind: "building",
            text: "Building",
            fact: hasText(step) ? `on ${step}` : eta,
            next: eta,
            tone: "ship",
        };
    }
    return null;
}
export function mergedStatus(pr, context) {
    const { now, eta } = context;
    const production = pr.productionEvidence;
    if (production?.state === "observed-live") {
        return {
            kind: "live",
            text: "Live",
            fact: formatClock(ms(production.observedAt)),
            next: null,
            tone: "ship",
        };
    }
    if (pr.evidenceCoverage && pr.evidenceCoverage.production !== "complete") {
        return partialProductionStatus(pr, context);
    }
    const active = activeMasterStatus(pr, context);
    if (active) {
        return active;
    }
    if (awaitingMasterRun(pr, now)) {
        return {
            kind: "building",
            text: "Merged",
            fact: `${formatDuration(now - ms(pr.mergedAt))} ago, master's run not started`,
            next: eta,
            tone: "ship",
        };
    }
    if (pr.shippedBy?.outcome === "failure") {
        return {
            kind: "failed",
            text: "Master run failed",
            fact: null,
            next: "fix master",
            tone: "danger",
        };
    }
    return { kind: "merged", text: "Merged", fact: "nothing to deploy", next: null, tone: "muted" };
}
//# sourceMappingURL=status-production.js.map