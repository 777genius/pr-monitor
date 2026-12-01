import type {
  PullRequestReader,
  PullRequestPage,
  PullRequestSnapshot,
  PullRequestSummary,
  ReaderResult,
  SnapshotIssue,
} from "@pr-monitor/core";
import { header, safeError } from "./errors.js";
import type { Sources, ReaderContext } from "./reader-context.js";
import { invalidRequest } from "./reader-context.js";
import { mapPullRequest, mapReview, mapRun, mapMerge, responseItems } from "./mapping.js";
import { collectChecks, latestChecks, checksCoverage } from "./commit-checks.js";
import { readPages, type ReadContext } from "./pagination.js";
import type { Read } from "./request-client.js";
import { isRepositoryKey } from "./remote.js";
import { InvalidResponse, timestamp } from "./validation.js";
import { expandWorkflows } from "./workflow-details.js";
import { assertRepositoryIdentity } from "./repository-binding.js";

export async function listPullRequests(
  request: Parameters<PullRequestReader["list"]>[0],
  context: ReaderContext,
): Promise<ReaderResult<PullRequestPage>> {
  const page = request.page ?? 1;
  if (
    !isRepositoryKey(request.repository) ||
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 1000
  ) {
    return invalidRequest();
  }
  try {
    assertRepositoryIdentity(context.expectedRepositoryId, context.expectedRepositoryId);
    const { owner, repo } = request.repository;
    const response = await context.read(
      `/repos/${owner}/${repo}/pulls?state=open&sort=updated&direction=desc&per_page=30&page=${page}`,
    );
    const items = responseItems(response.body).map((value) =>
      mapPullRequest(value, request.repository, context.expectedRepositoryId),
    );
    return {
      ok: true,
      value: {
        items,
        nextPage: /;\s*rel="?next"?/.test(header(response, "link") ?? "") ? page + 1 : null,
        fetchedAt: timestamp(context.now()),
      },
    };
  } catch (error) {
    return { ok: false, error: safeError(error, context.signal) };
  }
}

export async function collectSources(
  prefix: string,
  request: PullRequestSnapshot["pullRequest"],
  context: ReadContext,
): Promise<Sources> {
  const head = request.headSha;
  const [{ checks, statuses }, workflows, reviews] = await Promise.all([
    collectChecks(prefix, head, context),
    readPages(
      {
        section: "workflows",
        path: `${prefix}/actions/runs?head_sha=${head}`,
        key: "workflow_runs",
        map: (value) => {
          const run = mapRun(value, request.repository);
          if (run.headSha !== head) {
            throw new InvalidResponse();
          }
          return run;
        },
      },
      context,
    ),
    readPages(
      { section: "reviews", path: `${prefix}/pulls/${request.number}/reviews`, map: mapReview },
      context,
    ),
  ]);
  return { checks, statuses, workflows, reviews };
}

export async function verifyHead(
  prefix: string,
  original: PullRequestSummary,
  read: Read,
  expectedRepositoryId?: string,
): Promise<readonly SnapshotIssue[]> {
  const response = await read(`${prefix}/pulls/${original.number}`);
  const current = mapPullRequest(response.body, original.repository, expectedRepositoryId);
  if (current.number !== original.number) {
    throw new InvalidResponse();
  }
  if (current.headSha === original.headSha) {
    return [];
  }
  return [
    {
      section: "head",
      code: "head_changed",
      message: "The pull request changed while loading. Refresh to read its new head.",
      retryAt: null,
    },
  ];
}

export async function getPullRequest(
  request: Parameters<PullRequestReader["get"]>[0],
  context: ReaderContext,
  verifyRead: Read,
): Promise<ReaderResult<PullRequestSnapshot>> {
  const { repository, number } = request.pullRequest;
  if (
    !isRepositoryKey(repository) ||
    !Number.isSafeInteger(number) ||
    number < 1 ||
    number > 2_147_483_647
  ) {
    return invalidRequest();
  }
  try {
    assertRepositoryIdentity(context.expectedRepositoryId, context.expectedRepositoryId);
    const prefix = `/repos/${repository.owner}/${repository.repo}`;
    const response = await context.read(`${prefix}/pulls/${number}`);
    const pullRequest = mapPullRequest(response.body, repository, context.expectedRepositoryId);
    if (pullRequest.number !== number) {
      throw new InvalidResponse();
    }
    const sources = await collectSources(prefix, pullRequest, context);
    const details = await expandWorkflows(
      sources.workflows,
      { prefix, repository, maxRuns: context.maxRuns, maxAttempts: context.maxAttempts },
      context,
    );
    const issues = [
      ...sources.checks.issues,
      ...sources.statuses.issues,
      ...sources.workflows.issues,
      ...sources.reviews.issues,
      ...details.issues,
    ];
    issues.push(
      ...(await verifyHead(prefix, pullRequest, verifyRead, context.expectedRepositoryId)),
    );
    return {
      ok: true,
      value: {
        pullRequest,
        checks: latestChecks([...sources.checks.items, ...sources.statuses.items]),
        runs: details.runs,
        reviews: sources.reviews.items,
        merge: mapMerge(response.body),
        coverage: {
          checks: checksCoverage(sources),
          workflows: sources.workflows.coverage,
          jobs: details.coverage,
          reviews: sources.reviews.coverage,
        },
        fetchedAt: timestamp(context.now()),
        issues,
      },
    };
  } catch (error) {
    return { ok: false, error: safeError(error, context.signal) };
  }
}
