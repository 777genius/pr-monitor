import type {
  RepositoryBoardPullRequest,
  RepositoryBoardShippingDeployment,
  RepositoryBoardShippingRun,
  RepositoryBoardSnapshot,
} from "../models/repository-board.js";
import { hasText } from "./upstream/src/lib/text.js";

const SHA = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;

function positiveId(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

function boundRun(item: RepositoryBoardShippingRun, board: RepositoryBoardSnapshot): boolean {
  const run = item.run;
  return (
    run.repositoryId === board.repositoryId &&
    run.headRepositoryId === board.repositoryId &&
    run.event === "push" &&
    run.headBranch === board.defaultBranch &&
    hasText(run.nodeId) &&
    SHA.test(run.headSha) &&
    positiveId(run.id) &&
    positiveId(run.workflowId) &&
    positiveId(run.attempt) &&
    Number.isFinite(Date.parse(run.createdAt)) &&
    Date.parse(run.createdAt) <= Date.parse(board.generatedAt)
  );
}

function boundHistory(item: RepositoryBoardShippingRun, repositoryId: string): boolean {
  const { run, commitHistory } = item;
  return (
    commitHistory.repositoryId === repositoryId &&
    commitHistory.headSha === run.headSha &&
    commitHistory.coverage !== "unavailable" &&
    commitHistory.commits.length <= 100 &&
    commitHistory.commits.includes(run.headSha) &&
    commitHistory.commits.every((sha) => SHA.test(sha))
  );
}

/** Shared admission for timeline, production and observed-outcome scoring. */
export function shippingRuns(board: RepositoryBoardSnapshot): RepositoryBoardShippingRun[] {
  const source = board.shipping;
  const now = Date.parse(board.generatedAt);
  if (
    !source ||
    source.repositoryId !== board.repositoryId ||
    source.defaultBranch !== board.defaultBranch ||
    source.coverage === "unavailable" ||
    !Number.isFinite(Date.parse(source.observedAt)) ||
    Date.parse(source.observedAt) > now ||
    now - Date.parse(source.observedAt) > 120_000 ||
    source.runs.length > 4
  ) {
    return [];
  }
  const latest = new Map<number, RepositoryBoardShippingRun>();
  for (const item of source.runs) {
    const { run } = item;
    if (!boundRun(item, board) || !boundHistory(item, board.repositoryId)) {
      continue;
    }
    const prior = latest.get(run.id);
    if (!prior || prior.run.attempt < run.attempt) {
      latest.set(run.id, item);
    }
  }
  return [...latest.values()];
}

export function includesMergedCommit(
  item: RepositoryBoardShippingRun,
  pr: RepositoryBoardPullRequest,
  board: RepositoryBoardSnapshot,
): boolean {
  return (
    pr.state === "merged" &&
    pr.baseBranch === board.defaultBranch &&
    hasText(pr.mergeCommitSha) &&
    SHA.test(pr.mergeCommitSha) &&
    hasText(pr.mergedAt) &&
    Date.parse(item.run.createdAt) >= Date.parse(pr.mergedAt) &&
    item.commitHistory.commits.includes(pr.mergeCommitSha)
  );
}

export function shippingTargetDeployments(item: RepositoryBoardShippingRun, environment: string) {
  const run = item.run;
  return item.deployments.filter(
    (deployment) =>
      deployment.repositoryId === run.repositoryId &&
      deployment.sha === run.headSha &&
      deployment.environment === environment &&
      run.jobs.some((job) => job.id === deployment.jobId),
  );
}

function selectReplacement(
  ordered: readonly RepositoryBoardShippingRun[],
  own: RepositoryBoardShippingRun,
  environment: string | undefined,
): RepositoryBoardShippingRun {
  const replacements = ordered.filter(
    (item) =>
      item.run.id !== own.run.id &&
      item.run.conclusion !== "cancelled" &&
      Date.parse(item.run.createdAt) > Date.parse(own.run.createdAt) &&
      item.commitHistory.commits.includes(own.run.headSha),
  );
  const targetedReplacement = hasText(environment)
    ? replacements.find((item) => shippingTargetDeployments(item, environment).length > 0)
    : undefined;
  return own.run.conclusion === "cancelled" ? (targetedReplacement ?? replacements[0] ?? own) : own;
}

/** Select actual target evidence; replacement needs the same workflow and positive immutable ancestry. */
export function selectShippingRun(
  board: RepositoryBoardSnapshot,
  pr: RepositoryBoardPullRequest,
  environment = board.production?.environment,
) {
  const candidates = shippingRuns(board).filter((item) => includesMergedCommit(item, pr, board));
  const policy = board.shipping?.policy.deployment;
  const deployed = hasText(environment)
    ? candidates.filter((item) => shippingTargetDeployments(item, environment).length > 0)
    : [];
  const workflowIds = new Set(
    (deployed.length ? deployed : candidates).map(({ run }) => run.workflowId),
  );
  const workflowId =
    policy?.workflowId ?? (workflowIds.size === 1 ? [...workflowIds][0] : undefined);
  if (workflowId === undefined) {
    return null;
  }
  const ordered = candidates
    .filter(({ run }) => run.workflowId === workflowId)
    .toSorted(
      (a, b) => Date.parse(a.run.createdAt) - Date.parse(b.run.createdAt) || a.run.id - b.run.id,
    );
  const first = ordered.find(({ run }) => run.headSha === pr.mergeCommitSha) ?? ordered[0];
  // A successful build without the selected target must not hide a later actual deployment.
  // Positive target evidence still cannot replace an earlier deployment of this merge.
  const own =
    first && hasText(environment) && shippingTargetDeployments(first, environment).length === 0
      ? (ordered.find((item) => shippingTargetDeployments(item, environment).length > 0) ?? first)
      : first;
  if (!own) {
    return null;
  }
  const selected = selectReplacement(ordered, own, environment);
  const selectedTarget =
    hasText(environment) && shippingTargetDeployments(selected, environment).length > 0;
  const superseded = ordered.filter(
    (item) =>
      item.run.id !== selected.run.id &&
      (item.run.conclusion === "cancelled" ||
        (selectedTarget &&
          hasText(environment) &&
          shippingTargetDeployments(item, environment).length === 0)) &&
      Date.parse(item.run.createdAt) < Date.parse(selected.run.createdAt) &&
      selected.commitHistory.commits.includes(item.run.headSha),
  );
  return { selected, superseded };
}

/** Native registry reads use the same selected shipper as the board; a missing proof retains the exact merge SHA. */
export function repositoryBoardProductionCommit(
  board: RepositoryBoardSnapshot,
  environment?: string,
): string | null {
  const pr = board.pullRequests
    .filter(
      (item) =>
        item.state === "merged" &&
        item.baseBranch === board.defaultBranch &&
        hasText(item.mergeCommitSha) &&
        SHA.test(item.mergeCommitSha),
    )
    .toSorted(
      (a, b) => Date.parse(b.mergedAt ?? "") - Date.parse(a.mergedAt ?? "") || b.number - a.number,
    )[0];
  return pr
    ? (selectShippingRun(board, pr, environment)?.selected.run.headSha ?? pr.mergeCommitSha)
    : null;
}

function inactiveSuccessTime(
  deployment: RepositoryBoardShippingDeployment,
  start: number,
  latest: number,
): number | null {
  const history = deployment.statusHistory;
  // Use the first success for this exact job/environment, not an earlier attempt or inactivity.
  // Partial history cannot establish that first report for duration or accuracy.
  if (!history || history.coverage !== "complete" || history.items.length > 20) {
    return null;
  }
  const successes = history.items.flatMap((status) => {
    const at = Date.parse(status.createdAt);
    return status.state === "success" &&
      status.environment === deployment.environment &&
      Number.isFinite(at) &&
      at >= start &&
      at <= latest
      ? [at]
      : [];
  });
  return successes.length ? Math.min(...successes) : null;
}

/** Inactive reports retain a proven success time; they never supply a cancellation or replacement time. */
export function shippingDeploymentTime(
  deployment: RepositoryBoardShippingDeployment,
  item: RepositoryBoardShippingRun,
  wall: number,
): number | null {
  const jobs = item.run.jobs.filter((job) => job.id === deployment.jobId);
  const start = Date.parse(jobs[0]?.startedAt ?? "");
  const reported = Date.parse(deployment.observedAt ?? "");
  const valid =
    jobs.length === 1 &&
    Number.isFinite(start) &&
    Number.isFinite(reported) &&
    start >= Date.parse(item.run.createdAt) &&
    reported >= start &&
    reported <= wall;
  if (!valid) {
    return null;
  }
  return deployment.state === "inactive"
    ? inactiveSuccessTime(deployment, start, reported)
    : reported;
}

/** A successful target report is an actual outcome, not a claim that this deployment remains live. */
export function shippingDeploymentAt(
  board: RepositoryBoardSnapshot,
  pr: RepositoryBoardPullRequest,
  environment: string,
): number | null {
  const selected = selectShippingRun(board, pr, environment)?.selected;
  if (!selected || selected.run.jobsCoverage !== "complete") {
    return null;
  }
  const deployments = shippingTargetDeployments(selected, environment);
  if (
    !deployments.length ||
    deployments.some(
      (deployment) =>
        !["success", "inactive"].includes(deployment.state) ||
        shippingDeploymentTime(deployment, selected, Date.parse(board.generatedAt)) === null ||
        !selected.run.jobs.some(
          (job) =>
            job.id === deployment.jobId &&
            job.status === "completed" &&
            job.conclusion === "success" &&
            hasText(job.completedAt) &&
            hasText(job.startedAt) &&
            Date.parse(job.completedAt) >= Date.parse(job.startedAt) &&
            Date.parse(job.completedAt) <= Date.parse(board.generatedAt),
        ),
    )
  ) {
    return null;
  }
  return Math.max(
    ...deployments.map((deployment) =>
      shippingDeploymentTime(deployment, selected, Date.parse(board.generatedAt))!,
    ),
  );
}
