import type {
  Check,
  Coverage,
  PullRequestPage,
  PullRequestReader,
  PullRequestReaderWithBoard,
  RepositoryBoardReader,
  PullRequestSnapshot,
  PullRequestSummary,
  ReaderResult,
  Review,
  SnapshotIssue,
  WorkflowRun,
} from "@pr-monitor/core";
import { header, safeError } from "./errors.js";
import {
  mapCheck,
  mapMerge,
  mapPullRequest,
  mapReview,
  mapRun,
  mapStatus,
  responseItems,
} from "./mapping.js";
import { readPages, truncated, type ReadContext, type SourceItems } from "./pagination.js";
import { createRequestClient, type Read } from "./request-client.js";
import { isRepositoryKey } from "./remote.js";
import type { GitHubReaderOptions } from "./transport.js";
import { InvalidResponse, timestamp } from "./validation.js";
import { expandWorkflows } from "./workflow-details.js";
import { createRepositoryBoardReader } from "./repository-board-reader.js";

interface ReaderContext extends ReadContext {
  readonly now: () => string;
  readonly maxRuns: number;
  readonly maxAttempts: number;
}
interface Sources {
  readonly checks: SourceItems<Check>;
  readonly statuses: SourceItems<Check>;
  readonly workflows: SourceItems<WorkflowRun>;
  readonly reviews: SourceItems<Review>;
}

function limit(value: number | undefined, fallback: number, maximum: number): number {
  if (value === undefined) {
    return fallback;
  }
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum) {
    throw new RangeError(`Limit must be between 1 and ${maximum}.`);
  }
  return value;
}

function invalidRequest(): ReaderResult<never> {
  return {
    ok: false,
    error: {
      kind: "invalid_request",
      message: "A valid GitHub repository and pull request number are required.",
      retryAt: null,
    },
  };
}

function latestChecks(checks: readonly Check[]): readonly Check[] {
  const result = new Map<string, Check>();
  for (const check of checks) {
    const key = check.source === "check" ? check.id : check.context;
    if (!result.has(key)) {
      result.set(key, check);
    }
  }
  return [...result.values()];
}

async function listPullRequests(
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
    const { owner, repo } = request.repository;
    const response = await context.read(
      `/repos/${owner}/${repo}/pulls?state=open&sort=updated&direction=desc&per_page=30&page=${page}`,
    );
    const items = responseItems(response.body).map((value) =>
      mapPullRequest(value, request.repository),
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

async function collectSources(
  prefix: string,
  request: PullRequestSnapshot["pullRequest"],
  context: ReadContext,
): Promise<Sources> {
  const head = request.headSha;
  const [checks, statuses, workflows, reviews] = await Promise.all([
    readPages(
      {
        section: "checks",
        path: `${prefix}/commits/${head}/check-runs?filter=latest`,
        key: "check_runs",
        map: (value) => {
          const check = mapCheck(value);
          if (check.headSha !== head) {
            throw new InvalidResponse();
          }
          return check;
        },
      },
      context,
    ),
    readPages(
      {
        section: "checks",
        path: `${prefix}/commits/${head}/statuses`,
        map: (value) => mapStatus(value, head),
      },
      context,
    ),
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

function checksCoverage(sources: Sources): Coverage {
  if (sources.checks.coverage === "complete" && sources.statuses.coverage === "complete") {
    return "complete";
  }
  return sources.checks.coverage === "unavailable" && sources.statuses.coverage === "unavailable"
    ? "unavailable"
    : "partial";
}

async function verifyHead(
  prefix: string,
  original: PullRequestSummary,
  read: Read,
): Promise<readonly SnapshotIssue[]> {
  const response = await read(`${prefix}/pulls/${original.number}`);
  const current = mapPullRequest(response.body, original.repository);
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

async function getPullRequest(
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
    const prefix = `/repos/${repository.owner}/${repository.repo}`;
    const response = await context.read(`${prefix}/pulls/${number}`);
    const pullRequest = mapPullRequest(response.body, repository);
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
    issues.push(...(await verifyHead(prefix, pullRequest, verifyRead)));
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

/** Enrich a bounded active slice using the same grant-owned REST client and attempt reader.
 * Unread rows remain visible; this is not yet the progressive continuation scheduler.
 */
async function readBoardCi(
  request: Parameters<RepositoryBoardReader["read"]>[0],
  inventory: RepositoryBoardReader,
  context: ReaderContext,
  verifyRead: Read,
): ReturnType<RepositoryBoardReader["read"]> {
  const result = await inventory.read(request);
  if (!result.ok) return result;
  const board = result.value;
  const prefix = `/repos/${request.repository.owner}/${request.repository.repo}`;
  const candidates = board.pullRequests.filter((pr) => pr.state === "open");
  const targets = candidates.slice(0, 4);
  const enriched = new Map<number, NonNullable<(typeof candidates)[number]["ci"]>>();
  const issues = [...board.issues];
  if (targets.length < candidates.length) issues.push(truncated("workflows"));
  for (const pr of targets) {
    request.signal?.throwIfAborted();
    if (!/^[a-f0-9]{40,64}$/i.test(pr.headSha)) {
      issues.push({ section: "head", code: "invalid_response", message: "The PR head could not be verified.", retryAt: null });
      continue;
    }
    const ambiguousHead = board.pullRequests.some((other) => other.number !== pr.number && other.headSha === pr.headSha);
    const runs = await readPages({
      section: "workflows",
      path: `${prefix}/actions/runs?head_sha=${pr.headSha}`,
      key: "workflow_runs",
      map: (value) => {
        const run = mapRun(value, request.repository);
        if (run.headSha !== pr.headSha.toLowerCase()) throw new InvalidResponse();
        return run;
      },
    }, context);
    const applicable = runs.items.filter((run) =>
      run.event === "pull_request" &&
      (run.pullRequestNumbers?.length ? run.pullRequestNumbers.includes(pr.number) : !ambiguousHead)
    );
    const expanded = await expandWorkflows(
      { ...runs, items: applicable },
      { prefix, repository: request.repository, maxRuns: context.maxRuns, maxAttempts: context.maxAttempts },
      context,
    );
    const sourceIssues = [...runs.issues, ...expanded.issues];
    const stop = sourceIssues.find((issue) =>
      issue.code === "unauthorized" || issue.code === "forbidden" ||
      issue.code === "rate_limited" || issue.code === "aborted"
    );
    if (stop && (stop.code === "unauthorized" || stop.code === "forbidden" || stop.code === "rate_limited" || stop.code === "aborted"))
      return { ok: false, error: { kind: stop.code, message: stop.message, retryAt: stop.retryAt } };
    issues.push(...sourceIssues);
    // Recheck the current head using the same bounded client before publishing associated evidence.
    const headIssues = await verifyHead(prefix, pr, verifyRead);
    issues.push(...headIssues);
    if (headIssues.length) continue;
    const coverage = runs.coverage === "unavailable" ? "unavailable"
      : runs.coverage === "complete" && expanded.coverage === "complete" && applicable.length === runs.items.length
        ? "complete" : "partial";
    enriched.set(pr.number, { runs: expanded.runs, coverage });
  }
  return { ok: true, value: {
    ...board,
    // The observation includes job reads that finish after the inventory request.
    generatedAt: timestamp(context.now()),
    pullRequests: board.pullRequests.map((pr) => {
      const ci = enriched.get(pr.number);
      return ci ? { ...pr, ci } : pr;
    }),
    issues,
  } };
}

/** One reader instance belongs to one host authorization scope; recreate it when the grant changes. */
export function createGitHubReader(options: GitHubReaderOptions): PullRequestReaderWithBoard {
  const limits = {
    maxPages: limit(options.maxPages, 3, 10),
    maxRuns: limit(options.maxRuns, 4, 10),
    maxAttempts: limit(options.maxAttempts, 2, 3),
  };
  const now = options.now ?? (() => new Date().toISOString());
  const createRead = createRequestClient(options, now);
  const context = (budget: number, signal?: AbortSignal): ReaderContext => ({
    ...limits,
    now,
    read: createRead(budget, signal),
    ...(signal ? { signal } : {}),
  });
  const repositoryBoard = createRepositoryBoardReader(options);
  return {
    list: (request) => listPullRequests(request, context(1, request.signal)),
    // Reserve the final request for head verification within the same total limit.
    get: (request) =>
      getPullRequest(request, context(99, request.signal), createRead(1, request.signal)),
    repositoryBoard: async (request) => {
      try {
        // One budget across all REST workflow reads and final head checks in this slice.
        return await readBoardCi(request, repositoryBoard, context(56, request.signal), createRead(4, request.signal));
      } catch (error) {
        return { ok: false, error: safeError(error, request.signal) };
      }
    },
  };
}
