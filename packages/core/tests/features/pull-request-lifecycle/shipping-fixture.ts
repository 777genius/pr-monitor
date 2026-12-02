import type {
  RepositoryBoardShipping,
  RepositoryBoardShippingDeployment,
  RepositoryBoardShippingRun,
  WorkflowRun,
} from "../../../src/index.js";
import { board, generatedAt, pr, workflowRun } from "./repository-board-fixtures.js";

export const mergeA = "c".repeat(40);
export const mergeB = "d".repeat(40);
export const replacementSha = "e".repeat(40);
export const deployedAt = "2026-11-30T10:15:00.000Z";

export function shipRun(
  id: number,
  headSha: string,
  overrides: Partial<WorkflowRun> = {},
): WorkflowRun {
  return workflowRun({
    id,
    nodeId: `WFR_${id}`,
    workflowId: 10,
    name: "Release",
    headSha,
    repositoryId: "repo-node",
    headRepositoryId: "repo-node",
    event: "push",
    headBranch: "main",
    createdAt: "2026-11-30T10:11:00.000Z",
    startedAt: "2026-11-30T10:12:00.000Z",
    status: "completed",
    conclusion: "success",
    attempt: 1,
    url: `https://github.com/example/project/actions/runs/${id}/attempts/1`,
    jobs: [
      {
        id: id * 10 + 1,
        name: "Build",
        status: "completed",
        conclusion: "success",
        createdAt: null,
        startedAt: "2026-11-30T10:12:00.000Z",
        completedAt: "2026-11-30T10:13:00.000Z",
        url: null,
      },
      {
        id: id * 10 + 2,
        name: "Deploy service",
        status: "completed",
        conclusion: "success",
        createdAt: null,
        startedAt: "2026-11-30T10:13:00.000Z",
        completedAt: "2026-11-30T10:14:00.000Z",
        url: null,
      },
    ],
    ...overrides,
  });
}

export function proof(run: WorkflowRun, commits: readonly string[]): RepositoryBoardShippingRun {
  return {
    run,
    commitHistory: {
      repositoryId: "repo-node",
      headSha: run.headSha,
      commits,
      coverage: "partial",
    },
    deployments:
      run.conclusion === "success"
        ? [
            {
              id: `DEP_${run.id}`,
              jobId: run.jobs[1]!.id,
              repositoryId: "repo-node",
              sha: run.headSha,
              environment: "production",
              state: "success",
              observedAt: deployedAt,
            },
          ]
        : [],
  };
}

export function shipping(): RepositoryBoardShipping {
  const cancelled = shipRun(100, mergeA, {
    createdAt: "2026-11-30T10:01:00.000Z",
    startedAt: "2026-11-30T10:02:00.000Z",
    conclusion: "cancelled",
    jobs: [
      {
        id: 1001,
        name: "Build",
        status: "completed",
        conclusion: "cancelled",
        createdAt: null,
        startedAt: "2026-11-30T10:02:00.000Z",
        completedAt: "2026-11-30T10:05:00.000Z",
        url: null,
      },
    ],
  });
  return {
    repositoryId: "repo-node",
    defaultBranch: "main",
    observedAt: generatedAt,
    coverage: "partial",
    policy: {},
    runs: [
      proof(cancelled, [mergeA]),
      proof(shipRun(101, replacementSha), [replacementSha, mergeB, mergeA]),
    ],
  };
}

export function shippingBoard(source = shipping()) {
  return board(
    [
      pr({
        number: 7,
        nodeId: "PR_7",
        state: "merged",
        mergedAt: "2026-11-30T10:00:00.000Z",
        mergeCommitSha: mergeA,
        ci: { coverage: "complete", runs: [source.runs[0]!.run] },
      }),
      pr({
        number: 8,
        nodeId: "PR_8",
        state: "merged",
        mergedAt: "2026-11-30T10:10:00.000Z",
        mergeCommitSha: mergeB,
      }),
    ],
    {
      shipping: source,
      production: {
        environment: "production",
        observedAt: generatedAt,
        health: null,
        registry: null,
      },
    },
  );
}

export function targetedReplacement(): RepositoryBoardShipping {
  const source = shipping();
  const first = source.runs[0]!;
  const middle = source.runs[1]!;
  const final = proof(
    shipRun(102, "f".repeat(40), {
      createdAt: "2026-11-30T10:20:00.000Z",
      startedAt: "2026-11-30T10:21:00.000Z",
      jobs: middle.run.jobs.map((job, index) => ({
        ...job,
        id: 1021 + index,
        startedAt: index === 0 ? "2026-11-30T10:21:00.000Z" : "2026-11-30T10:22:00.000Z",
        completedAt: index === 0 ? "2026-11-30T10:22:00.000Z" : "2026-11-30T10:23:00.000Z",
      })),
    }),
    ["f".repeat(40), replacementSha, mergeB, mergeA],
  );
  return {
    ...source,
    runs: [
      {
        ...first,
        deployments: [
          {
            ...middle.deployments[0]!,
            jobId: first.run.jobs[0]!.id,
            sha: mergeA,
            state: "inactive",
            observedAt: "2026-11-30T10:05:00.000Z",
          },
        ],
      },
      { ...middle, deployments: [] },
      {
        ...final,
        deployments: final.deployments.map((item) => ({
          ...item,
          observedAt: "2026-11-30T10:24:00.000Z",
        })),
      },
    ],
  };
}

export function inactiveShipping(): RepositoryBoardShipping {
  const source = shipping();
  return {
    ...source,
    runs: source.runs.map((item) => ({
      ...item,
      deployments: item.deployments.map((deployment): RepositoryBoardShippingDeployment => ({
        ...deployment,
        state: "inactive",
        observedAt: "2026-11-30T11:00:00.000Z",
        statusHistory: {
          coverage: "complete",
          items: [
            {
              id: "STATUS_INACTIVE",
              state: "inactive",
              environment: deployment.environment,
              createdAt: "2026-11-30T11:00:00.000Z",
            },
            {
              id: "STATUS_REPEAT_SUCCESS",
              state: "success",
              environment: deployment.environment,
              createdAt: "2026-11-30T10:16:00.000Z",
            },
            {
              id: "STATUS_SUCCESS",
              state: "success",
              environment: deployment.environment,
              createdAt: deployedAt,
            },
          ],
        },
      })),
    })),
  };
}
