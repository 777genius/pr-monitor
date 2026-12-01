import type { RepositoryBoardPullRequest, SnapshotIssue, WorkflowRun } from "@pr-monitor/core";
import { oldPendingRuns } from "./board-ci-pending.js";
import type { KnownBoardRun, PendingBoardRuns } from "./board-ci-pending.js";
import type { BoardCiRead } from "./board-ci-types.js";
import { mapJob, mapRun } from "./mapping.js";
import { issueFor, readPages } from "./pagination.js";
import { InvalidResponse, record, timestamp } from "./validation.js";

function verifyKnownRun(run: WorkflowRun, known: KnownBoardRun, input: BoardCiRead): void {
  const previous = known.run;
  if (
    run.repositoryId !== input.board.repositoryId ||
    run.repositoryId !== previous.repositoryId ||
    run.repositoryDatabaseId !== previous.repositoryDatabaseId ||
    run.headRepositoryId !== known.headRepositoryId ||
    run.headRepositoryDatabaseId !== previous.headRepositoryDatabaseId ||
    run.id !== previous.id ||
    run.workflowId !== previous.workflowId ||
    run.attempt !== previous.attempt ||
    run.headSha !== known.targetSha ||
    run.event !== previous.event ||
    run.headBranch !== previous.headBranch ||
    run.createdAt !== previous.createdAt
  ) {
    throw new InvalidResponse();
  }
}

function knownJob(value: unknown, run: WorkflowRun) {
  const body = record(value);
  if (
    (body.run_id !== undefined && body.run_id !== run.id) ||
    (body.run_attempt !== undefined && body.run_attempt !== run.attempt) ||
    (body.head_sha !== undefined && body.head_sha !== run.headSha)
  ) {
    throw new InvalidResponse();
  }
  return mapJob(value);
}

async function terminalKnownRun(known: KnownBoardRun, input: BoardCiRead) {
  const path = `${input.prefix}/actions/runs/${known.run.id}/attempts/${known.run.attempt}`;
  const response = await input.reader.read(path);
  const run = mapRun(response.body, input.request.repository);
  verifyKnownRun(run, known, input);
  if (run.status !== "completed") {
    return { observation: null, issues: [] };
  }
  const jobs = await readPages(
    {
      section: "jobs",
      path: `${path}/jobs`,
      key: "jobs",
      map: (value) => knownJob(value, run),
    },
    { ...input.reader, maxPages: 1 },
  );
  const observation: KnownBoardRun | null =
    jobs.coverage === "complete"
      ? { ...known, run: { ...run, jobs: jobs.items, jobsCoverage: jobs.coverage } }
      : null;
  return { observation, issues: jobs.issues };
}

/** Two known old executions per visited PR, charged to the existing CI read budget. */
export async function reconcileKnownRuns(
  pr: RepositoryBoardPullRequest,
  input: BoardCiRead,
  pending: PendingBoardRuns | undefined,
): Promise<{ records: KnownBoardRun[]; issues: SnapshotIssue[] }> {
  const records: KnownBoardRun[] = [];
  const issues: SnapshotIssue[] = [];
  if (!pending) {
    return { records, issues };
  }
  for (const [key, item] of oldPendingRuns(pr, pending)) {
    input.request.signal?.throwIfAborted();
    pending.set(key, { ...item, checkedAt: Date.parse(timestamp(input.reader.now())) });
    try {
      const result = await terminalKnownRun(item.observation, input);
      issues.push(...result.issues);
      if (result.observation) {
        records.push(result.observation);
      }
    } catch (error) {
      issues.push(issueFor("workflows", error, input.request.signal));
    }
  }
  return { records, issues };
}
