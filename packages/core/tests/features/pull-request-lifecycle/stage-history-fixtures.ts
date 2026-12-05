import type { RepositoryBoardStageHistory, WorkflowRun } from "../../../src/index.js";
import { generatedAt, workflowRun } from "./repository-board-fixtures.js";

export function historyRun(input: {
  id: number;
  start?: string;
  seconds?: number;
  overrides?: Partial<WorkflowRun>;
}): WorkflowRun {
  const start = input.start ?? "2026-11-30T09:00:00.000Z";
  const end = new Date(Date.parse(start) + (input.seconds ?? 600) * 1000).toISOString();
  const headSha = "a".repeat(40);
  const run = workflowRun({
    id: input.id,
    nodeId: `WFR_${input.id}`,
    repositoryId: "repo-node",
    headRepositoryId: "repo-node",
    event: "pull_request",
    headBranch: "feature",
    conclusion: "success",
    createdAt: start,
    startedAt: start,
    headSha,
    definitionPath: ".github/workflows/ci.yml",
    definition: {
      path: ".github/workflows/ci.yml",
      commitSha: headSha,
      blobSha: "b".repeat(40),
      jobs: [
        { id: "tests", label: "Tests", bases: ["Tests"], needs: [], gated: false, reusable: false },
      ],
    },
    jobs: [
      {
        id: input.id * 10,
        name: "Tests",
        status: "completed",
        conclusion: "success",
        createdAt: start,
        startedAt: start,
        completedAt: end,
        url: null,
      },
    ],
    ...input.overrides,
  });
  return bindHistoryDefinition(run);
}

function bindHistoryDefinition(run: WorkflowRun): WorkflowRun {
  if (run.event !== "pull_request" || !run.definition) {
    return run;
  }
  return {
    ...run,
    definition: {
      ...run.definition,
      runBinding: {
        runId: run.id,
        runNodeId: run.nodeId!,
        workflowId: run.workflowId,
        attempt: run.attempt,
        repositoryId: run.repositoryId!,
        headSha: run.headSha,
        event: run.event,
      },
    },
  };
}

export function stageHistory(
  runs: readonly WorkflowRun[],
  overrides: Partial<RepositoryBoardStageHistory> = {},
): RepositoryBoardStageHistory {
  return {
    repositoryId: "repo-node",
    windowStart: "2026-11-23T12:00:00.000Z",
    windowEnd: generatedAt,
    observedAt: generatedAt,
    coverage: "complete",
    policy: {},
    runs,
    ...overrides,
  };
}

export function runningChecks(): WorkflowRun {
  const run = historyRun({ id: 999, start: "2026-11-30T11:58:00.000Z" });
  return {
    ...run,
    status: "in_progress",
    conclusion: null,
    jobs: [{ ...run.jobs[0]!, status: "in_progress", conclusion: null, completedAt: null }],
  };
}
