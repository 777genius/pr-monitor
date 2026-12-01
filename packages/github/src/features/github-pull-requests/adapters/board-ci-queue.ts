import type { RepositoryBoardPullRequest, WorkflowRun } from "@pr-monitor/core";
import type { BoardCi, BoardCiRead } from "./board-ci-types.js";
import { definitionsForRuns } from "./board-ci-runs.js";
import { verifyBoardQueue } from "./board-ci-verification.js";
import { mapRun } from "./mapping.js";
import { readPages } from "./pagination.js";
import { expandWorkflows } from "./workflow-details.js";
import { InvalidResponse, hasText, timestamp } from "./validation.js";

function queueHead(pr: RepositoryBoardPullRequest, input: BoardCiRead): string | null {
  const queue = pr.queue;
  const enqueuedAt = Date.parse(queue?.enqueuedAt ?? "");
  return pr.state === "open" &&
    queue?.headCommit?.repositoryId === input.board.repositoryId &&
    hasText(queue.headCommit.sha) &&
    Number.isFinite(enqueuedAt) &&
    enqueuedAt <= Date.parse(input.board.generatedAt)
    ? queue.headCommit.sha.toLowerCase()
    : null;
}

function matchesQueue(
  run: WorkflowRun,
  pr: RepositoryBoardPullRequest,
  input: BoardCiRead,
): boolean {
  return (
    run.event === "merge_group" &&
    run.repositoryId === input.board.repositoryId &&
    run.headRepositoryId === input.board.repositoryId &&
    Date.parse(run.createdAt) >= Date.parse(pr.queue?.enqueuedAt ?? "")
  );
}

/** The queue's provider-issued commit proves membership; a branch-name pattern never does. */
export async function readQueueCi(pr: RepositoryBoardPullRequest, input: BoardCiRead) {
  const headSha = queueHead(pr, input);
  if (headSha === null || !pr.queue) {
    return;
  }
  const runs = await readPages(
    {
      section: "merge_queue",
      path: `${input.prefix}/actions/runs?head_sha=${headSha}`,
      key: "workflow_runs",
      map: (value) => {
        const run = mapRun(value, input.request.repository);
        if (run.headSha !== headSha) {
          throw new InvalidResponse();
        }
        return run;
      },
    },
    input.reader,
  );
  const applicable = runs.items.filter((run) => matchesQueue(run, pr, input));
  const expanded = await expandWorkflows(
    { ...runs, items: applicable },
    {
      prefix: input.prefix,
      repository: input.request.repository,
      maxRuns: input.reader.maxRuns,
      maxAttempts: input.reader.maxAttempts,
    },
    input.reader,
  );
  const definitions = await definitionsForRuns(expanded.runs, true, input);
  const verified = await verifyBoardQueue(pr, input);
  const value: NonNullable<BoardCi["queue"]> = {
    entryId: pr.queue.id,
    headSha,
    runs: definitions.runs,
    coverage:
      runs.coverage === "unavailable"
        ? "unavailable"
        : runs.coverage === "complete" &&
            expanded.coverage === "complete" &&
            applicable.length === runs.items.length
          ? "complete"
          : "partial",
    observedAt: timestamp(input.reader.now()),
  };
  return {
    ...(verified.unchanged ? { value } : {}),
    queue: verified.queue,
    issues: [...runs.issues, ...expanded.issues, ...definitions.issues, ...verified.issues],
  };
}
