import type {
  RepositoryBoardPullRequest,
  SnapshotIssue,
  ReaderResult,
  ReaderError,
} from "@pr-monitor/core";
import type { BoardCi, BoardCiRead } from "./board-ci-types.js";
import { workflowsForTarget, definitionsForRuns } from "./board-ci-runs.js";
import { collectChecks, latestChecks, checksCoverage } from "./commit-checks.js";
import { readMergeDeployments } from "./deployment-evidence.js";
import { verifyBoardHead } from "./board-ci-verification.js";
import { hasText, timestamp } from "./validation.js";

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
): Promise<ReaderResult<{ ci: BoardCi | null; issues: readonly SnapshotIssue[] }>> {
  const { prefix, reader: context } = input;
  const mergeBuild = pr.state === "merged";
  const { runs, applicable, expanded } = await workflowsForTarget(pr, targetSha, input);
  const checkSources = !mergeBuild
    ? await collectChecks(prefix, targetSha.toLowerCase(), context)
    : undefined;
  const definitions = await definitionsForRuns(expanded.runs, mergeBuild, input);
  const deployments = await deploymentsForTarget(pr, targetSha, input);
  const issues = [
    ...runs.issues,
    ...expanded.issues,
    ...(checkSources ? [...checkSources.checks.issues, ...checkSources.statuses.issues] : []),
    ...definitions.issues,
    ...(deployments ? deployments.issues.map(deploymentIssue) : []),
  ];
  const stop = stopIssue(issues);
  if (stop) {
    return { ok: false, error: stop };
  }
  const verified = await verifyBoardHead(pr, targetSha, input);
  issues.push(...verified.issues);
  if (verified.issues.length) {
    return { ok: true, value: { ci: null, issues } };
  }
  const coverage =
    runs.coverage === "unavailable"
      ? "unavailable"
      : runs.coverage === "complete" &&
          expanded.coverage === "complete" &&
          applicable.length === runs.items.length
        ? "complete"
        : "partial";
  const ci: BoardCi = {
    runs: definitions.runs,
    coverage,
    observedAt: timestamp(context.now()),
    mergeStateConfirmed: verified.mergeStateConfirmed,
    ...(checkSources
      ? {
          checks: latestChecks([...checkSources.checks.items, ...checkSources.statuses.items]),
          checksCoverage: checksCoverage(checkSources),
        }
      : {}),
    ...(deployments
      ? { deployments: { items: deployments.items, coverage: deployments.coverage } }
      : {}),
  };
  return { ok: true, value: { ci, issues } };
}
