import type { WorkflowRun } from "../models/snapshot.js";
import type { RepositoryBoardStageHistory } from "../models/stage-history.js";
import type { Span, StageKind } from "./upstream/src/model.js";
import { completedRunEnd, projectLane, trainingEligible } from "./workflow-timing.js";
import { hasText } from "./upstream/src/lib/text.js";
import { boundWorkflowDefinition } from "./workflow-definition-binding.js";

function definitionKey(run: WorkflowRun, history: RepositoryBoardStageHistory): string | null {
  const definition = boundWorkflowDefinition(run);
  return definition && hasText(run.event)
    ? JSON.stringify([history.repositoryId, run.workflowId, definition.blobSha, run.event, "first"])
    : null;
}

function workflowFor(run: WorkflowRun, key: string | null): NonNullable<Span["workflow"]> | null {
  return hasText(key)
    ? run.definition!.jobs.map((job) => ({ ...job, bases: [...job.bases], needs: [...job.needs] }))
    : null;
}

function completeSpan(
  run: WorkflowRun,
  history: RepositoryBoardStageHistory,
  kind: StageKind,
): Span | null {
  const start = run.startedAt;
  const created = Date.parse(run.createdAt);
  const wall = Date.parse(history.windowEnd);
  if (
    run.attempt !== 1 ||
    run.repositoryId !== history.repositoryId ||
    !hasText(start) ||
    !Number.isFinite(Date.parse(start)) ||
    !Number.isFinite(created) ||
    created < Date.parse(history.windowStart) ||
    Date.parse(start) < created ||
    Date.parse(start) > wall
  ) {
    return null;
  }
  const end = completedRunEnd(run, Date.parse(start), wall);
  const lanes = run.jobs.flatMap((job) => projectLane(job, wall));
  if (
    !hasText(end) ||
    !trainingEligible(run, lanes) ||
    Date.parse(end) <= Date.parse(start) ||
    lanes.some(
      (lane) =>
        Date.parse(lane.start) < Date.parse(start) ||
        Date.parse(lane.end!) <= Date.parse(lane.start),
    )
  ) {
    return null;
  }
  const key = definitionKey(run, history);
  return {
    id: JSON.stringify([
      history.repositoryId,
      run.workflowId,
      run.id,
      run.attempt,
      run.headSha,
      kind,
    ]),
    current: false,
    historyKey: key,
    trainingEligible: true,
    workflow: workflowFor(run, key),
    kind,
    start,
    end,
    outcome: "success",
    label: run.name,
    url: run.url,
    lanes,
  };
}

function deploymentSpans(run: WorkflowRun, history: RepositoryBoardStageHistory): Span[] {
  const policy = history.policy.deployment;
  if (!policy || run.workflowId !== policy.workflowId) {
    return [];
  }
  const full = completeSpan(run, history, "verify");
  if (!full) {
    return [];
  }
  const names = new Set(policy.jobNames);
  const deployed = full.lanes!.filter((lane) => names.has(lane.name));
  if (
    names.size === 0 ||
    !policy.jobNames.every((name) => deployed.some((lane) => lane.name === name))
  ) {
    return [];
  }
  const start = new Date(Math.min(...deployed.map((lane) => Date.parse(lane.start)))).toISOString();
  const end = new Date(Math.max(...deployed.map((lane) => Date.parse(lane.end!)))).toISOString();
  const verify = {
    ...full,
    end: start,
    lanes: full.lanes!.filter((lane) => !names.has(lane.name)),
  };
  const deploy = {
    ...full,
    id: JSON.stringify([
      history.repositoryId,
      run.workflowId,
      run.id,
      run.attempt,
      run.headSha,
      "deploy",
    ]),
    kind: "deploy" as const,
    start,
    end,
    lanes: deployed,
  };
  return [verify, deploy];
}

export function historicalSpans(
  history: RepositoryBoardStageHistory,
  defaultBranch: string | null,
): Span[] {
  const seen = new Set<string>();
  let pushes = 0;
  return history.runs
    .toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .flatMap((run) => {
      const id = JSON.stringify([run.id, run.attempt]);
      if (seen.has(id)) {
        return [];
      }
      seen.add(id);
      if (
        run.event === "pull_request" ||
        (run.event === "merge_group" && run.headRepositoryId === history.repositoryId)
      ) {
        const span = completeSpan(run, history, run.event === "pull_request" ? "checks" : "queue");
        return span ? [span] : [];
      }
      if (
        run.event !== "push" ||
        run.headBranch !== defaultBranch ||
        run.headRepositoryId !== history.repositoryId ||
        run.workflowId !== history.policy.deployment?.workflowId ||
        pushes++ >= 25
      ) {
        return [];
      }
      return deploymentSpans(run, history);
    });
}
