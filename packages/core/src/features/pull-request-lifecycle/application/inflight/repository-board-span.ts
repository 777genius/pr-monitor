import { completedRunEnd, projectLane, trainingEligible, outcome } from "./workflow-timing.js";
import type {
  RepositoryBoardPullRequest,
  RepositoryBoardSnapshot,
} from "../models/repository-board.js";
import { hasText } from "./upstream/src/lib/text.js";
import type { WorkflowRun } from "../models/snapshot.js";
import type { Span, Lane } from "./upstream/src/model.js";
import { boundWorkflowDefinition } from "./workflow-definition-binding.js";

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
  const definition = boundWorkflowDefinition(run);
  return {
    historyKey:
      definition && hasText(run.event)
        ? JSON.stringify([
            board.repositoryId,
            run.workflowId,
            definition.blobSha,
            run.event,
            run.attempt === 1 ? "first" : "rerun",
          ])
        : null,
    workflow: definition
      ? definition.jobs.map((job) => ({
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
  return projectRunSpan(run, board, { kind, current });
}

export function projectRunSpan(
  run: WorkflowRun,
  board: RepositoryBoardSnapshot,
  selection: { kind: "checks" | "queue" | "verify"; current: boolean },
): Span | null {
  const { kind, current } = selection;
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
