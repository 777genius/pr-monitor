import type { Coverage, RepositoryKey, SnapshotIssue, WorkflowRun } from "@pr-monitor/core";
import { mapJob, mapRun } from "./mapping.js";
import {
  issueFor,
  readPages,
  truncated,
  type ReadContext,
  type SourceItems,
} from "./pagination.js";
import { InvalidResponse } from "./validation.js";

interface Expansion {
  readonly prefix: string;
  readonly repository: RepositoryKey;
  readonly maxRuns: number;
  readonly maxAttempts: number;
}
export interface WorkflowDetails {
  readonly runs: readonly WorkflowRun[];
  readonly coverage: Coverage;
  readonly issues: readonly SnapshotIssue[];
}

async function expandRun(
  current: WorkflowRun,
  input: Expansion,
  context: ReadContext,
): Promise<WorkflowDetails> {
  const runs: WorkflowRun[] = [];
  const issues: SnapshotIssue[] =
    current.attempt > input.maxAttempts ? [truncated("workflows")] : [];
  let coverage: Coverage = current.attempt > input.maxAttempts ? "partial" : "complete";
  for (
    let attempt = Math.max(1, current.attempt - input.maxAttempts + 1);
    attempt <= current.attempt;
    attempt++
  ) {
    let run = current;
    try {
      if (attempt !== current.attempt) {
        const historical = await context.read(
          `${input.prefix}/actions/runs/${current.id}/attempts/${attempt}`,
        );
        run = mapRun(historical.body, input.repository);
        validateHistoricalRun(run, current, attempt);
      }
      const jobs = await readPages(
        {
          section: "jobs",
          path: `${input.prefix}/actions/runs/${current.id}/attempts/${attempt}/jobs`,
          map: mapJob,
          key: "jobs",
        },
        context,
      );
      if (jobs.coverage !== "complete") {
        coverage = "partial";
      }
      issues.push(...jobs.issues);
      runs.push({ ...run, jobs: jobs.items, jobsCoverage: jobs.coverage });
    } catch (error) {
      coverage = "partial";
      issues.push(issueFor("workflows", error, context.signal));
      // A failed current attempt expansion must not make an older failed attempt current.
      if (attempt === current.attempt) {
        runs.push({ ...current, jobs: [], jobsCoverage: "unavailable" });
      }
    }
  }
  return { runs, coverage, issues };
}

export async function expandWorkflows(
  workflows: SourceItems<WorkflowRun>,
  input: Expansion,
  context: ReadContext,
): Promise<WorkflowDetails> {
  const expanded = await Promise.all(
    workflows.items.slice(0, input.maxRuns).map((run) => expandRun(run, input, context)),
  );
  const limited = workflows.items.length > input.maxRuns;
  const coverage =
    limited || expanded.some((item) => item.coverage !== "complete")
      ? "partial"
      : workflows.coverage;
  return {
    runs: [...expanded.flatMap((item) => item.runs), ...workflows.items.slice(input.maxRuns)],
    coverage,
    issues: [...expanded.flatMap((item) => item.issues), ...(limited ? [truncated("jobs")] : [])],
  };
}

function validateHistoricalRun(run: WorkflowRun, current: WorkflowRun, attempt: number): void {
  if (
    run.id !== current.id ||
    run.workflowId !== current.workflowId ||
    run.attempt !== attempt ||
    run.headSha !== current.headSha ||
    (run.event !== undefined && current.event !== undefined && run.event !== current.event) ||
    (run.headBranch !== undefined &&
      current.headBranch !== undefined &&
      run.headBranch !== current.headBranch) ||
    (run.repositoryId !== undefined &&
      current.repositoryId !== undefined &&
      run.repositoryId !== current.repositoryId) ||
    (run.headRepositoryId !== undefined &&
      current.headRepositoryId !== undefined &&
      run.headRepositoryId !== current.headRepositoryId)
  ) {
    throw new InvalidResponse();
  }
}
