import type {
  RepositoryBoardReadRequest,
  RepositoryBoardSnapshot,
  SnapshotIssue,
  WorkflowRun,
} from "@pr-monitor/core";
import type { BoardCiContext } from "./board-ci-types.js";
import { mapRun } from "./mapping.js";
import { issueFor, readPages, truncated } from "./pagination.js";
import { SourceFailure } from "./errors.js";
import { assertRepositoryIdentity } from "./repository-binding.js";
import { hasText, timestamp } from "./validation.js";
import { readShippingJobs } from "./board-shipping-jobs.js";
import { readShippingProof, type ShippingCandidate } from "./board-shipping-proof.js";

function stop(issues: readonly SnapshotIssue[]): void {
  const issue = issues.find((item) =>
    ["unauthorized", "forbidden", "rate_limited", "aborted", "invalid_request"].includes(item.code),
  );
  if (
    issue &&
    issue.code !== "truncated" &&
    issue.code !== "head_changed" &&
    issue.code !== "source_permission_missing"
  ) {
    throw new SourceFailure({ kind: issue.code, message: issue.message, retryAt: issue.retryAt });
  }
}

function applicable(run: WorkflowRun, board: RepositoryBoardSnapshot): boolean {
  return (
    run.event === "push" &&
    run.headBranch === board.defaultBranch &&
    run.repositoryId === board.repositoryId &&
    run.headRepositoryId === board.repositoryId &&
    run.workflowId <= 2_147_483_647 &&
    hasText(run.nodeId) &&
    Date.parse(run.createdAt) <= Date.parse(board.generatedAt) &&
    board.pullRequests.some(
      (pr) =>
        pr.state === "merged" &&
        pr.baseBranch === board.defaultBranch &&
        hasText(pr.mergedAt) &&
        Date.parse(run.createdAt) >= Date.parse(pr.mergedAt),
    )
  );
}

async function shippingCandidates(
  board: RepositoryBoardSnapshot,
  context: BoardCiContext,
  issues: SnapshotIssue[],
) {
  const prefix = `/repos/${board.repository.owner}/${board.repository.repo}`;
  const inventory = await readPages(
    {
      section: "workflows",
      path: `${prefix}/actions/runs?event=push&branch=${encodeURIComponent(board.defaultBranch!)}`,
      key: "workflow_runs",
      map: (value) => {
        const run = mapRun(value, board.repository);
        assertRepositoryIdentity(run.repositoryId, board.repositoryId);
        return run;
      },
    },
    { ...context.reader, maxPages: 1 },
  );
  issues.push(...inventory.issues);
  stop(issues);
  const known = board.pullRequests.flatMap((pr) =>
    pr.ci?.stale === true ? [] : (pr.ci?.runs ?? []),
  );
  const unique = new Map<number, WorkflowRun>();
  // Fresh inventory owns mutable run state; exact-head reads only fill missing candidates.
  for (const run of [...known, ...inventory.items]) {
    if (applicable(run, board)) {
      unique.set(run.id, run);
    }
  }
  const all = [...unique.values()].toSorted(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id,
  );
  return { items: all.slice(0, 4), complete: inventory.coverage === "complete" && all.length <= 4 };
}

async function shippingEvidence(
  board: RepositoryBoardSnapshot,
  request: RepositoryBoardReadRequest,
  context: BoardCiContext,
  issues: SnapshotIssue[],
) {
  const graphql = context.shippingRead;
  if (!graphql) {
    throw new SourceFailure({
      kind: "unknown",
      message: "Shipping relationships are unavailable.",
      retryAt: null,
    });
  }
  const selected = await shippingCandidates(board, context, issues);
  const prefix = `/repos/${board.repository.owner}/${board.repository.repo}`;
  const candidates: ShippingCandidate[] = [];
  for (const run of selected.items) {
    const jobs = await readShippingJobs(prefix, run, context.reader);
    issues.push(...jobs.issues);
    stop(issues);
    candidates.push({ run, jobs });
  }
  const runs = candidates.length
    ? await readShippingProof({
        board,
        candidates,
        graphql,
        includeDeployments:
          context.reader.observeDeployments && request.includeDeployments === true,
        now: context.reader.now,
        ...(request.signal ? { signal: request.signal } : {}),
      })
    : [];
  const complete =
    selected.complete &&
    runs.length === selected.items.length &&
    runs.every(
      (item) =>
        item.commitHistory.coverage === "complete" &&
        item.run.jobsCoverage === "complete" &&
        item.deployments.every(
          (deployment) =>
            deployment.state !== "inactive" || deployment.statusHistory?.coverage === "complete",
        ),
    );
  if (!complete) {
    issues.push(truncated("workflows"));
  }
  return { runs, complete };
}

/** Optional shipping reads run last and consume the existing shared budgets; they reserve no inventory/detail slots. */
export async function attachShipping(
  board: RepositoryBoardSnapshot,
  request: RepositoryBoardReadRequest,
  context: BoardCiContext,
): Promise<RepositoryBoardSnapshot> {
  if (
    !hasText(board.defaultBranch) ||
    !board.pullRequests.some(
      (pr) =>
        pr.state === "merged" &&
        pr.baseBranch === board.defaultBranch &&
        hasText(pr.mergeCommitSha),
    )
  ) {
    return board;
  }
  const issues: SnapshotIssue[] = [];
  let evidence: Awaited<ReturnType<typeof shippingEvidence>> = { runs: [], complete: false };
  try {
    evidence = await shippingEvidence(board, request, context, issues);
  } catch (error) {
    issues.push(issueFor("workflows", error, request.signal));
    stop(issues);
  }
  request.signal?.throwIfAborted();
  const observedAt = timestamp(context.reader.now());
  return {
    ...board,
    generatedAt: observedAt,
    shipping: {
      repositoryId: board.repositoryId,
      defaultBranch: board.defaultBranch,
      observedAt,
      coverage: evidence.complete ? "complete" : evidence.runs.length ? "partial" : "unavailable",
      policy: request.stageHistory ?? {},
      runs: evidence.runs,
    },
    issues: [...board.issues, ...issues],
  };
}
