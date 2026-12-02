import type {
  RepositoryBoardShippingRun,
  RepositoryBoardSnapshot,
} from "../models/repository-board.js";
import type { Outcome, Span } from "./upstream/src/model.js";
import { projectRunSpan } from "./repository-board-span.js";
import { projectLane } from "./workflow-timing.js";
import { hasText } from "./upstream/src/lib/text.js";
import { shippingDeploymentTime, shippingTargetDeployments } from "./shipping-evidence.js";

function combined(outcomes: readonly Outcome[]): Outcome {
  return outcomes.includes("failure")
    ? "failure"
    : outcomes.includes("running") || outcomes.includes("queued")
      ? "running"
      : outcomes.includes("cancelled")
        ? "cancelled"
        : "success";
}

function deploymentSelection(item: RepositoryBoardShippingRun, board: RepositoryBoardSnapshot) {
  const policy = board.shipping?.policy.deployment;
  const target = board.production?.environment;
  const reports = hasText(target) ? shippingTargetDeployments(item, target) : [];
  if (reports.length) {
    return {
      jobs: item.run.jobs.filter((job) => reports.some((report) => report.jobId === job.id)),
      reports,
    };
  }
  if (
    !policy ||
    policy.workflowId !== item.run.workflowId ||
    policy.jobNames.length === 0 ||
    policy.jobNames.length > 25
  ) {
    return null;
  }
  const jobs = item.run.jobs.filter((job) => policy.jobNames.includes(job.name));
  return policy.jobNames.every((name) => jobs.filter((job) => job.name === name).length === 1)
    ? { jobs, reports: [] }
    : null;
}

function reportedOutcome(states: readonly string[]): Outcome | null {
  if (states.some((state) => state === "failure" || state === "error")) {
    return "failure";
  }
  if (states.every((state) => ["success", "pending", "queued", "in_progress"].includes(state))) {
    return states.every((state) => state === "success") ? "success" : "running";
  }
  return null;
}

type DeploymentSelection = NonNullable<ReturnType<typeof deploymentSelection>>;

function deploymentGeometry(
  item: RepositoryBoardShippingRun,
  selected: DeploymentSelection,
  full: Span,
  wall: number,
) {
  const lanes = selected.jobs.flatMap((job) => projectLane(job, wall));
  if (
    lanes.length !== selected.jobs.length ||
    lanes.some((lane) => Date.parse(lane.start) < Date.parse(full.start))
  ) {
    return null;
  }
  const reportTimes = selected.reports.flatMap((report) => {
    const at = shippingDeploymentTime(report, item, wall);
    return at === null ? [] : [at];
  });
  const reportState = selected.reports.length
    ? reportedOutcome(
        selected.reports.map((report) => (report.state === "inactive" ? "success" : report.state)),
      )
    : undefined;
  if (reportState === null || reportTimes.length !== selected.reports.length) {
    return null;
  }
  const state = combined([
    ...lanes.map((lane) => lane.outcome),
    ...(reportState ? [reportState] : []),
  ]);
  const start = new Date(Math.min(...lanes.map((lane) => Date.parse(lane.start)))).toISOString();
  const ended =
    state !== "running" && state !== "queued" && lanes.every((lane) => hasText(lane.end));
  const end = ended
    ? new Date(
        Math.max(...lanes.map((lane) => Date.parse(lane.end!)), ...reportTimes),
      ).toISOString()
    : null;
  return { start, end, outcome: state, lanes };
}

function verificationSpan(
  item: RepositoryBoardShippingRun,
  selected: DeploymentSelection,
  full: Span,
  deploymentStart: string,
): Span | null {
  const lanes = (full.lanes ?? []).filter(
    (lane) => !selected.jobs.some((job) => String(job.id) === lane.id),
  );
  const jobs = item.run.jobs.filter(
    (job) =>
      !selected.jobs.some((selectedJob) => selectedJob.id === job.id) &&
      job.conclusion !== "skipped",
  );
  // A queued job without a start has no lane, but remains unfinished verification.
  if (lanes.length !== jobs.length) {
    return null;
  }
  const state = lanes.length ? combined(lanes.map((lane) => lane.outcome)) : "success";
  const end = lanes.length
    ? lanes.every((lane) => hasText(lane.end))
      ? new Date(Math.max(...lanes.map((lane) => Date.parse(lane.end!)))).toISOString()
      : null
    : deploymentStart;
  return {
    ...full,
    end,
    outcome: state,
    lanes,
    workflow: null,
    historyKey: null,
    trainingEligible: false,
  };
}

/** Split only explicitly configured jobs or exact provider job→deployment relations; never a generic green run. */
export function shippingSpans(
  item: RepositoryBoardShippingRun,
  board: RepositoryBoardSnapshot,
): Span[] {
  const full = projectRunSpan(item.run, board, { kind: "verify", current: true });
  if (!full) {
    return [];
  }
  const selected = deploymentSelection(item, board);
  if (
    !selected ||
    item.run.jobsCoverage !== "complete" ||
    selected.jobs.length === 0 ||
    selected.jobs.some((job) => job.conclusion === "skipped")
  ) {
    return [full];
  }
  const deploy = deploymentGeometry(item, selected, full, Date.parse(board.generatedAt));
  const verify = deploy ? verificationSpan(item, selected, full, deploy.start) : null;
  if (!deploy || !verify) {
    return [full];
  }
  return [
    verify,
    {
      ...full,
      ...deploy,
      id: JSON.stringify([
        board.repositoryId,
        item.run.workflowId,
        item.run.id,
        item.run.attempt,
        item.run.headSha,
        "deploy",
      ]),
      kind: "deploy",
      label: "Deploy",
      // Deployment timing is a separate stage; never reuse a whole-workflow DAG/cohort.
      workflow: null,
      historyKey: null,
      trainingEligible: false,
    },
  ];
}
