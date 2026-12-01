import type { RepositoryBoardPullRequest, RepositoryBoardSnapshot } from "@pr-monitor/core";
import type { BoardCi } from "./board-ci-types.js";

type History = NonNullable<BoardCi["history"]>;
export type BoardRunHistory = Map<string, History>;
const MAX_RETAINED_RUNS = 128;

function key(item: History[number]): string {
  const run = item.run;
  return JSON.stringify([
    item.pullRequestNodeId,
    run.workflowId,
    run.id,
    run.attempt,
    item.targetSha,
    item.kind,
  ]);
}

function completedAt(item: History[number]): number {
  const run = item.run;
  const active = run.jobs.filter((job) => job.conclusion !== "skipped");
  if (
    run.status !== "completed" ||
    run.jobsCoverage !== "complete" ||
    active.length === 0 ||
    run.jobs.some((job) => job.status !== "completed")
  ) {
    return NaN;
  }
  const times = active.map((job) => Date.parse(job.completedAt ?? ""));
  if (times.some((time) => !Number.isFinite(time))) {
    return NaN;
  }
  const end = Math.max(...times);
  return end >= Date.parse(run.startedAt ?? "") ? end : NaN;
}

function withinWindow(item: History[number], board: RepositoryBoardSnapshot): boolean {
  const time = completedAt(item);
  return (
    item.run.status === "completed" &&
    item.run.repositoryId === board.repositoryId &&
    Number.isFinite(time) &&
    time >= Date.parse(board.windowStart) &&
    time <= Date.parse(board.generatedAt)
  );
}

export function retainRunHistory(
  previous: BoardRunHistory | undefined,
  board: RepositoryBoardSnapshot,
): BoardRunHistory {
  const admitted = new Set(board.pullRequests.map((pr) => pr.nodeId));
  const records = [...(previous?.values() ?? [])]
    .flat()
    .filter((item) => admitted.has(item.pullRequestNodeId) && withinWindow(item, board))
    .toSorted((a, b) => completedAt(b) - completedAt(a))
    .slice(0, MAX_RETAINED_RUNS);
  const result: BoardRunHistory = new Map();
  for (const item of records) {
    result.set(item.pullRequestNodeId, [...(result.get(item.pullRequestNodeId) ?? []), item]);
  }
  return result;
}

/** Only facts previously admitted by the current-head/queue reader survive an epoch change. */
export function rememberRunHistory(
  pr: RepositoryBoardPullRequest,
  ci: BoardCi,
  history: BoardRunHistory,
): void {
  const records = new Map((history.get(pr.nodeId) ?? []).map((item) => [key(item), item]));
  const targetSha = pr.state === "merged" ? pr.mergeCommitSha : pr.headSha;
  if (targetSha !== null) {
    for (const run of ci.runs) {
      if (run.status !== "completed" || run.headSha !== targetSha.toLowerCase()) {
        continue;
      }
      const item: History[number] = {
        pullRequestNodeId: pr.nodeId,
        headRepositoryId: run.headRepositoryId ?? pr.headRepositoryId,
        targetSha: run.headSha,
        kind: pr.state === "merged" ? "verify" : "checks",
        run,
      };
      records.set(key(item), item);
    }
  }
  for (const run of ci.queue?.runs ?? []) {
    if (run.status !== "completed" || run.headSha !== ci.queue?.headSha) {
      continue;
    }
    const item: History[number] = {
      pullRequestNodeId: pr.nodeId,
      headRepositoryId: run.headRepositoryId ?? null,
      targetSha: run.headSha,
      kind: "queue",
      run,
    };
    records.set(key(item), item);
  }
  history.set(
    pr.nodeId,
    [...records.values()]
      .toSorted((a, b) => completedAt(b) - completedAt(a))
      .slice(0, MAX_RETAINED_RUNS),
  );
}

export function withRunHistory(
  pr: RepositoryBoardPullRequest,
  history: BoardRunHistory,
): RepositoryBoardPullRequest {
  const records = history.get(pr.nodeId);
  if (!records || records.length === 0) {
    return pr;
  }
  return {
    ...pr,
    ci: {
      ...(pr.ci ?? { runs: [], coverage: "unavailable" as const }),
      history: records,
      historyCoverage: "partial",
    },
  };
}
