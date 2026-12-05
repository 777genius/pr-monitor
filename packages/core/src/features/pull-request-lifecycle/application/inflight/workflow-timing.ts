import { hasText } from "./upstream/src/lib/text.js";
import type { Conclusion, ExecutionStatus, WorkflowRun } from "../models/snapshot.js";
import type { Outcome, Lane } from "./upstream/src/model.js";

export function completedRunEnd(run: WorkflowRun, startMs: number, wall: number): string | null {
  if (
    run.jobsCoverage !== "complete" ||
    !run.jobs.length ||
    run.jobs.some((job) => job.status !== "completed")
  ) {
    return null;
  }
  const relevant = run.jobs.filter((job) => job.conclusion !== "skipped");
  if (
    !relevant.length ||
    relevant.some(
      (job) =>
        !hasText(job.completedAt) ||
        !Number.isFinite(Date.parse(job.completedAt)) ||
        Date.parse(job.completedAt) > wall,
    )
  ) {
    return null;
  }
  const latest = Math.max(...relevant.map((job) => Date.parse(job.completedAt!)));
  return latest < startMs ? null : new Date(latest).toISOString();
}

export function projectLane(job: WorkflowRun["jobs"][number], wall: number): Lane[] {
  const state = outcome(job.status, job.conclusion);
  const jobStart = job.startedAt;
  if (
    !state ||
    !hasText(jobStart) ||
    !Number.isFinite(Date.parse(jobStart)) ||
    Date.parse(jobStart) > wall
  ) {
    return [];
  }
  const jobEnd = job.status === "completed" ? job.completedAt : null;
  if (
    job.status === "completed" &&
    (!hasText(jobEnd) ||
      !Number.isFinite(Date.parse(jobEnd)) ||
      Date.parse(jobEnd) < Date.parse(jobStart) ||
      Date.parse(jobEnd) > wall)
  ) {
    return [];
  }
  return [
    {
      id: String(job.id),
      name: job.name,
      start: jobStart,
      end: jobEnd,
      outcome: state,
      url: job.url ?? "",
    },
  ];
}

export function trainingEligible(run: WorkflowRun, lanes: Lane[]): boolean {
  return (
    run.status === "completed" &&
    run.conclusion === "success" &&
    run.jobsCoverage === "complete" &&
    run.jobs.every(
      (job) =>
        job.status === "completed" &&
        (job.conclusion === "skipped" ||
          (job.conclusion === "success" && hasText(job.startedAt) && hasText(job.completedAt))),
    ) &&
    lanes.length === run.jobs.filter((job) => job.conclusion !== "skipped").length
  );
}

export function outcome(status: ExecutionStatus, conclusion: Conclusion | null): Outcome | null {
  if (status === "in_progress") {
    return "running";
  }
  if (
    status === "queued" ||
    status === "waiting" ||
    status === "pending" ||
    status === "requested"
  ) {
    return "queued";
  }
  if (status !== "completed") {
    return null;
  }
  if (conclusion === "success" || conclusion === "failure" || conclusion === "cancelled") {
    return conclusion;
  }
  return conclusion === "timed_out" || conclusion === "startup_failure" ? "failure" : null;
}
