import type { RepositoryBoardPullRequest, RepositoryBoardSnapshot } from "@pr-monitor/core";
import type { BoardRunHistory } from "./board-ci-history.js";
import type { BoardCi } from "./board-ci-types.js";

export type KnownBoardRun = NonNullable<BoardCi["history"]>[number];
export interface PendingBoardRun {
  readonly observation: KnownBoardRun;
  readonly observedAt: number;
  readonly checkedAt: number;
}
export type PendingBoardRuns = Map<string, PendingBoardRun>;
const MAX_PENDING_RUNS = 128;

export function knownRunKey(item: KnownBoardRun): string {
  const run = item.run;
  return JSON.stringify([
    run.repositoryId,
    item.pullRequestNodeId,
    run.workflowId,
    run.id,
    run.attempt,
    item.targetSha,
    item.kind,
  ]);
}

export function retainPendingRuns(
  previous: PendingBoardRuns | undefined,
  board: RepositoryBoardSnapshot,
): PendingBoardRuns {
  const admitted = new Set(board.pullRequests.map((pr) => pr.nodeId));
  const cutoff = Date.parse(board.windowStart);
  const now = Date.parse(board.generatedAt);
  return new Map(
    [...(previous ?? [])]
      .filter(
        ([, item]) =>
          admitted.has(item.observation.pullRequestNodeId) &&
          item.observation.run.repositoryId === board.repositoryId &&
          item.observedAt >= cutoff &&
          item.observedAt <= now,
      )
      .toSorted((a, b) => b[1].observedAt - a[1].observedAt)
      .slice(0, MAX_PENDING_RUNS),
  );
}

function observedRuns(pr: RepositoryBoardPullRequest, ci: BoardCi): KnownBoardRun[] {
  const target = pr.state === "merged" ? pr.mergeCommitSha : pr.headSha;
  const primary = ci.runs
    .filter((run) => run.headSha === target?.toLowerCase())
    .map((run) => ({
      pullRequestNodeId: pr.nodeId,
      headRepositoryId: run.headRepositoryId ?? pr.headRepositoryId,
      targetSha: run.headSha,
      kind: pr.state === "merged" ? ("verify" as const) : ("checks" as const),
      run,
    }));
  const queued = (ci.queue?.runs ?? [])
    .filter((run) => run.headSha === ci.queue?.headSha)
    .map((run) => ({
      pullRequestNodeId: pr.nodeId,
      headRepositoryId: run.headRepositoryId ?? null,
      targetSha: run.headSha,
      kind: "queue" as const,
      run,
    }));
  return [...primary, ...queued];
}

/** Called only after the current PR/queue identity fence admitted these source observations. */
export function rememberPendingRuns(
  pr: RepositoryBoardPullRequest,
  ci: BoardCi,
  pending: PendingBoardRuns,
  repositoryId: string,
): void {
  const observedAt = Date.parse(ci.observedAt ?? "");
  if (!Number.isFinite(observedAt)) {
    return;
  }
  for (const item of observedRuns(pr, ci)) {
    if (item.run.repositoryId !== repositoryId) {
      continue;
    }
    const key = knownRunKey(item);
    if (item.run.status === "completed") {
      pending.delete(key);
    } else if (item.run.status !== "unknown") {
      pending.set(key, {
        observation: item,
        observedAt,
        checkedAt: pending.get(key)?.checkedAt ?? 0,
      });
    }
  }
  const overflow = [...pending]
    .toSorted((a, b) => b[1].observedAt - a[1].observedAt)
    .slice(MAX_PENDING_RUNS);
  for (const [key] of overflow) {
    pending.delete(key);
  }
}

/** Reconciled completions never enter current-head runs or readiness checks. */
export function rememberReconciledRuns(
  reconciled: readonly KnownBoardRun[],
  history: BoardRunHistory,
  pending: PendingBoardRuns,
): void {
  for (const item of reconciled) {
    if (item.run.status !== "completed") {
      continue;
    }
    const old = history.get(item.pullRequestNodeId) ?? [];
    const records = new Map(old.map((record) => [knownRunKey(record), record]));
    const key = knownRunKey(item);
    records.set(key, item);
    history.set(item.pullRequestNodeId, [...records.values()]);
    pending.delete(key);
  }
}

export function oldPendingRuns(
  pr: RepositoryBoardPullRequest,
  pending: PendingBoardRuns,
): [string, PendingBoardRun][] {
  const target = pr.state === "merged" ? pr.mergeCommitSha : pr.headSha;
  return [...pending]
    .filter(
      ([, item]) =>
        item.observation.pullRequestNodeId === pr.nodeId &&
        item.observation.targetSha !==
          (item.observation.kind === "queue" ? pr.queue?.headCommit?.sha : target),
    )
    .toSorted((a, b) => a[1].checkedAt - b[1].checkedAt)
    .slice(0, 2);
}
