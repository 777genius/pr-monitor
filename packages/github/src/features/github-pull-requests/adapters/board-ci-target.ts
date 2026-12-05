import type {
  RepositoryBoardPullRequest,
  SnapshotIssue,
  ReaderResult,
  ReaderError,
} from "@pr-monitor/core";
import type { BoardCi, BoardCiRead, BoardCiTarget } from "./board-ci-types.js";
import { workflowsForTarget, definitionsForRuns } from "./board-ci-runs.js";
import { collectChecks, latestChecks, checksCoverage } from "./commit-checks.js";
import { readMergeDeployments } from "./deployment-evidence.js";
import { verifyBoardHead } from "./board-ci-verification.js";
import { readQueueCi } from "./board-ci-queue.js";
import { hasText, timestamp } from "./validation.js";
import type { PendingBoardRuns } from "./board-ci-pending.js";
import { reconcileKnownRuns } from "./board-ci-reconciliation.js";

function stopIssue(issues: readonly SnapshotIssue[]): ReaderError | null {
  const stop = issues.find(
    (issue) =>
      issue.code === "unauthorized" ||
      issue.code === "forbidden" ||
      issue.code === "rate_limited" ||
      issue.code === "aborted",
  );
  return stop &&
    (stop.code === "unauthorized" ||
      stop.code === "forbidden" ||
      stop.code === "rate_limited" ||
      stop.code === "aborted")
    ? { kind: stop.code, message: stop.message, retryAt: stop.retryAt }
    : null;
}

function deploymentIssue(issue: SnapshotIssue): SnapshotIssue {
  return issue.code === "forbidden"
    ? {
        ...issue,
        code: "source_permission_missing",
        message: "Deployment reports are unavailable with the current GitHub permissions.",
      }
    : issue;
}

async function deploymentsForTarget(
  pr: RepositoryBoardPullRequest,
  targetSha: string,
  input: BoardCiRead,
) {
  return pr.state === "merged" &&
    input.reader.observeDeployments &&
    input.request.includeDeployments === true &&
    hasText(pr.mergedAt)
    ? await readMergeDeployments(input.prefix, targetSha, pr.mergedAt, input.reader)
    : undefined;
}

export async function readTargetCi(
  pr: RepositoryBoardPullRequest,
  targetSha: string,
  input: BoardCiRead,
  pending?: PendingBoardRuns,
): Promise<ReaderResult<BoardCiTarget>> {
  const { prefix, reader: context } = input;
  const mergeBuild = pr.state === "merged";
  const reconciled = await reconcileKnownRuns(pr, input, pending);
  const reconcileStop = stopIssue(reconciled.issues);
  if (reconcileStop) {
    return { ok: false, error: reconcileStop };
  }
  const workflows = await workflowsForTarget(pr, targetSha, input);
  const { runs, expanded } = workflows;
  const checkSources = !mergeBuild
    ? await collectChecks(prefix, targetSha.toLowerCase(), context)
    : undefined;
  const definitions = await definitionsForRuns(expanded.runs, mergeBuild, input);
  const deployments = await deploymentsForTarget(pr, targetSha, input);
  const queue = await readQueueCi(pr, input);
  const issues = [
    ...reconciled.issues,
    ...runs.issues,
    ...expanded.issues,
    ...(checkSources ? [...checkSources.checks.issues, ...checkSources.statuses.issues] : []),
    ...definitions.issues,
    ...(deployments ? deployments.issues.map(deploymentIssue) : []),
    ...(queue ? queue.issues : []),
  ];
  const stop = stopIssue(issues);
  if (stop) {
    return { ok: false, error: stop };
  }
  const verified = await verifyBoardHead(pr, targetSha, input);
  issues.push(...verified.issues);
  if (verified.issues.length) {
    return { ok: true, value: { ci: null, issues, ...(queue ? { queue: null } : {}) } };
  }
  const ci: BoardCi = {
    runs: definitions.runs,
    coverage: workflowCoverage(workflows),
    observedAt: timestamp(context.now()),
    mergeStateConfirmed: verified.mergeStateConfirmed,
    ...commitChecksEvidence(checkSources),
    ...(deployments
      ? { deployments: { items: deployments.items, coverage: deployments.coverage } }
      : {}),
    ...(queue?.value ? { queue: queue.value } : {}),
  };
  return {
    ok: true,
    value: {
      ci,
      issues,
      reconciledRuns: reconciled.records,
      ...(queue ? { queue: queue.queue } : {}),
    },
  };
}

function commitChecksEvidence(source: Awaited<ReturnType<typeof collectChecks>> | undefined) {
  return source
    ? {
        checks: latestChecks([...source.checks.items, ...source.statuses.items]),
        checksCoverage: checksCoverage(source),
      }
    : {};
}

function workflowCoverage(
  source: Awaited<ReturnType<typeof workflowsForTarget>>,
): BoardCi["coverage"] {
  if (source.runs.coverage === "unavailable") {
    return "unavailable";
  }
  return source.runs.coverage === "complete" &&
    source.expanded.coverage === "complete" &&
    source.applicable.length === source.runs.items.length
    ? "complete"
    : "partial";
}
