import type {
  RepositoryBoardPullRequest,
  RepositoryBoardSnapshot,
} from "../models/repository-board.js";
import { hasText } from "./upstream/src/lib/text.js";
import type { Conclusion, ExecutionStatus, WorkflowRun } from "../models/snapshot.js";
import type { Outcome, Span, Lane } from "./upstream/src/model.js";

function completedRunEnd(run: WorkflowRun, startMs: number, wall: number): string | null {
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

function projectLane(job: WorkflowRun["jobs"][number], wall: number): Lane[] {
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

function trainingEligible(run: WorkflowRun, lanes: Lane[]): boolean {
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

function admittedKind(
  run: WorkflowRun,
  pr: RepositoryBoardPullRequest,
  board: RepositoryBoardSnapshot,
): "verify" | "checks" | null {
  const kind = pr.state === "merged" ? "verify" : "checks";
  const expected = kind === "verify" ? pr.mergeCommitSha : pr.headSha;
  if (!hasText(expected) || run.headSha.toLowerCase() !== expected.toLowerCase()) {
    return null;
  }
  if (
    kind === "verify" &&
    (pr.baseBranch !== board.defaultBranch ||
      !hasText(pr.mergedAt) ||
      Date.parse(run.createdAt) < Date.parse(pr.mergedAt))
  ) {
    return null;
  }
  return kind;
}

function runDefinition(
  run: WorkflowRun,
  board: RepositoryBoardSnapshot,
): Pick<Span, "historyKey" | "workflow"> {
  return {
    historyKey:
      run.definition?.commitSha === run.headSha && hasText(run.event)
        ? JSON.stringify([
            board.repositoryId,
            run.workflowId,
            run.definition.blobSha,
            run.event,
            run.attempt === 1 ? "first" : "rerun",
          ])
        : null,
    workflow:
      run.definition?.commitSha === run.headSha
        ? run.definition.jobs.map((job) => ({
            ...job,
            bases: [...job.bases],
            needs: [...job.needs],
          }))
        : null,
  };
}

export function runSpan(
  run: WorkflowRun,
  pr: RepositoryBoardPullRequest,
  board: RepositoryBoardSnapshot,
  current: boolean,
): Span | null {
  const kind = admittedKind(run, pr, board);
  if (!kind) {
    return null;
  }
  const result = outcome(run.status, run.conclusion);
  if (!result) {
    return null;
  }
  // A later rerun may have the original run's createdAt. Do not use it as its queue timestamp.
  const start = result === "queued" ? (run.attempt === 1 ? run.createdAt : null) : run.startedAt;
  if (!hasText(start) || !Number.isFinite(Date.parse(start))) {
    return null;
  }
  const startMs = Date.parse(start);
  const wall = Date.parse(board.generatedAt);
  if (startMs > wall) {
    return null;
  }
  const end = run.status === "completed" ? completedRunEnd(run, startMs, wall) : null;
  if (run.status === "completed" && !hasText(end)) {
    return null;
  }
  const lanes: Lane[] = run.jobs.flatMap((job) => projectLane(job, wall));
  return {
    id: JSON.stringify([
      board.repositoryId,
      run.workflowId,
      run.id,
      run.attempt,
      run.headSha,
      kind,
    ]),
    current,
    ...runDefinition(run, board),
    trainingEligible: trainingEligible(run, lanes),
    kind,
    start,
    end,
    outcome: result,
    label: run.name,
    url: run.url,
    lanes,
    skipped: run.jobs.filter((job) => job.conclusion === "skipped").map((job) => job.name),
  };
}
