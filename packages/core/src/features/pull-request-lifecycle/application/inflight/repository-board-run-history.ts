import type {
  RepositoryBoardPullRequest,
  RepositoryBoardRunHistory,
  RepositoryBoardSnapshot,
} from "../models/repository-board.js";
import type { Span } from "./upstream/src/model.js";
import { projectRunSpan } from "./repository-board-span.js";

function admitted(
  item: RepositoryBoardRunHistory,
  pr: RepositoryBoardPullRequest,
  board: RepositoryBoardSnapshot,
): boolean {
  const run = item.run;
  if (
    item.pullRequestNodeId !== pr.nodeId ||
    run.status !== "completed" ||
    run.repositoryId !== board.repositoryId ||
    run.headSha !== item.targetSha ||
    run.headRepositoryId !== item.headRepositoryId
  ) {
    return false;
  }
  if (item.kind === "checks") {
    return run.event === "pull_request";
  }
  return (
    run.headRepositoryId === board.repositoryId &&
    run.event === (item.kind === "queue" ? "merge_group" : "push")
  );
}

export function historicalCiSpans(
  pr: RepositoryBoardPullRequest,
  board: RepositoryBoardSnapshot,
): Span[] {
  return (pr.ci?.history ?? []).flatMap((item) => {
    if (!admitted(item, pr, board)) {
      return [];
    }
    const span = projectRunSpan(item.run, board, { kind: item.kind, current: false });
    return span && span.end !== null && Date.parse(span.end) >= Date.parse(board.windowStart)
      ? [span]
      : [];
  });
}

/** Queue identity is from the provider entry, not from enqueue markers or branch patterns. */
export function queueCiSpans(
  pr: RepositoryBoardPullRequest,
  board: RepositoryBoardSnapshot,
): Span[] {
  const queue = pr.queue;
  const ci = pr.ci?.queue;
  if (
    !queue ||
    !ci ||
    queue.id !== ci.entryId ||
    queue.headCommit?.sha !== ci.headSha ||
    queue.headCommit.repositoryId !== board.repositoryId ||
    pr.state !== "open"
  ) {
    return [];
  }
  const latest = new Map<number, number>();
  for (const run of ci.runs) {
    latest.set(run.id, Math.max(latest.get(run.id) ?? 0, run.attempt));
  }
  return ci.runs.flatMap((run) => {
    if (
      run.event !== "merge_group" ||
      run.headSha !== ci.headSha ||
      run.repositoryId !== board.repositoryId ||
      run.headRepositoryId !== board.repositoryId ||
      (pr.ci?.stale === true && run.status !== "completed")
    ) {
      return [];
    }
    const current = pr.ci?.stale !== true && run.attempt === latest.get(run.id);
    const span = projectRunSpan(run, board, { kind: "queue", current });
    return span ? [span] : [];
  });
}
