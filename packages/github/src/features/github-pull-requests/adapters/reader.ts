import type {
  Check,
  Coverage,
  PullRequestPage,
  PullRequestReader,
  PullRequestReaderWithBoard,
  RepositoryBoardReader,
  RepositoryBoardPullRequest,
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
import { issueFor, readPages, truncated, type ReadContext, type SourceItems } from "./pagination.js";
import { createRequestClient, type Read } from "./request-client.js";
import { isRepositoryKey } from "./remote.js";
import type { GitHubReaderOptions } from "./transport.js";
import { InvalidResponse, record, timestamp } from "./validation.js";
import { expandWorkflows } from "./workflow-details.js";
import { readPushDefinition } from "./workflow-definition.js";
import { readMergeDeployments } from "./deployment-evidence.js";
import { createRepositoryBoardReaderFromSources } from "./repository-board-reader.js";
import { coordinateSources } from "./source-coordinator.js";

interface ReaderContext extends ReadContext {
  readonly now: () => string;
  readonly maxRuns: number;
  readonly maxAttempts: number;
  readonly observeDeployments: boolean;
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

async function collectChecks(prefix: string, head: string, context: ReadContext): Promise<Pick<Sources, "checks" | "statuses">> {
  const [checks, statuses] = await Promise.all([
    readPages(
      {
        section: "checks",
        path: `${prefix}/commits/${head}/check-runs?filter=latest`,
        key: "check_runs",
        map: (value) => {
          const check = mapCheck(value);
          if (check.headSha !== head.toLowerCase()) {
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
  ]);
  return { checks, statuses };
}

async function collectSources(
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

function checksCoverage(sources: Pick<Sources, "checks" | "statuses">): Coverage {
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

type BoardCi = NonNullable<RepositoryBoardPullRequest["ci"]>;
interface BoardCiState {
  repositoryId: string;
  observed: Map<string, BoardCi>;
  visited: Map<string, number>;
}
const boardCiKey = (pr: RepositoryBoardPullRequest): string =>
  JSON.stringify([pr.nodeId, pr.number, pr.state, pr.headRepositoryId, pr.headSha, pr.baseBranch, pr.mergeCommitSha]);

/** Bounded fair slices within one grant. Retained terminal attempts are history only. */
async function readBoardCi(
  request: Parameters<RepositoryBoardReader["read"]>[0],
  inventory: RepositoryBoardReader,
  context: ReaderContext,
  verifyRead: Read,
  previous: BoardCiState | undefined,
  save: (state: BoardCiState) => void,
): ReturnType<RepositoryBoardReader["read"]> {
  const result = await inventory.read(request);
  if (!result.ok) {return result;}
  const board = result.value;
  const prefix = `/repos/${request.repository.owner}/${request.repository.repo}`;
  const candidates = board.pullRequests.filter((pr) => pr.state === "open" ||
    (pr.state === "merged" && pr.mergeCommitSha !== null && pr.baseBranch === board.defaultBranch));
  const observed = new Map<string, BoardCi>();
  const visited = new Map<string, number>();
  if (previous?.repositoryId === board.repositoryId) {
    const cutoff = Date.parse(board.generatedAt) - 5 * 60_000;
    for (const pr of candidates) {
      const key = boardCiKey(pr);
      const lastVisit = previous.visited.get(key);
      if (lastVisit !== undefined) {visited.set(key, lastVisit);}
      const old = previous.observed.get(key);
      if (old?.observedAt && Date.parse(old.observedAt) >= cutoff && Date.parse(old.observedAt) <= Date.parse(board.generatedAt))
        {observed.set(key, old);}
    }
  }
  const priority = (pr: RepositoryBoardPullRequest): number =>
    visited.get(boardCiKey(pr)) ?? -1;
  const targets = [...candidates].sort((a, b) => priority(a) - priority(b)).slice(0, 4);
  const enriched = new Map<number, BoardCi>();
  const issues = [...board.issues];
  if (targets.length < candidates.length) {issues.push(truncated("workflows"));}
  for (const pr of targets) {
    request.signal?.throwIfAborted();
    visited.set(boardCiKey(pr), Date.parse(timestamp(context.now())));
    const mergeBuild = pr.state === "merged";
    const targetSha = mergeBuild ? pr.mergeCommitSha : pr.headSha;
    if (!targetSha || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(targetSha)) {
      issues.push({ section: "head", code: "invalid_response", message: "The PR head could not be verified.", retryAt: null });
      continue;
    }
    const ambiguousHead = board.pullRequests.some((other) => other.number !== pr.number && other.headSha === pr.headSha);
    const runs = await readPages({
      section: "workflows",
      path: `${prefix}/actions/runs?head_sha=${targetSha}`,
      key: "workflow_runs",
      map: (value) => {
        const run = mapRun(value, request.repository);
        if (run.headSha !== targetSha.toLowerCase()) {throw new InvalidResponse();}
        return run;
      },
    }, context);
    const applicable = runs.items.filter((run) => {
      if (run.repositoryId !== board.repositoryId) {return false;}
      if (mergeBuild) {return run.event === "push" && run.headBranch === board.defaultBranch &&
        run.headRepositoryId === board.repositoryId &&
        pr.mergedAt !== null && Date.parse(run.createdAt) >= Date.parse(pr.mergedAt);}
      if (run.event !== "pull_request" || !pr.headRepositoryId ||
          run.headRepositoryId !== pr.headRepositoryId ||
          (run.headBranch !== undefined && run.headBranch !== pr.headBranch)) {return false;}
      if (run.pullRequestNumbers?.length) {return !!run.repositoryDatabaseId && !!run.headRepositoryDatabaseId &&
        run.pullRequestRefs?.some((relation) => relation.number === pr.number &&
          relation.headSha === targetSha.toLowerCase() &&
          relation.baseRepositoryDatabaseId === run.repositoryDatabaseId &&
          relation.headRepositoryDatabaseId === run.headRepositoryDatabaseId) === true;}
      // Missing relation is common for fork runs. Require exact repository/head,
      // branch corroboration and a complete inventory before using this fallback.
      return !ambiguousHead && board.coverage.openPullRequests === "complete" &&
        run.headBranch === pr.headBranch;
    });
    const expanded = await expandWorkflows(
      { ...runs, items: applicable },
      { prefix, repository: request.repository, maxRuns: context.maxRuns, maxAttempts: context.maxAttempts },
      context,
    );
    const checkSources = !mergeBuild ? await collectChecks(prefix, targetSha.toLowerCase(), context) : undefined;
    const sourceIssues = [...runs.issues, ...expanded.issues, ...(checkSources ? [...checkSources.checks.issues, ...checkSources.statuses.issues] : [])];
    const definitions = new Map<string, NonNullable<WorkflowRun["definition"]>>();
    const attempted = new Set<string>();
    const enrichedRuns: WorkflowRun[] = [];
    for (const run of expanded.runs) {
      if (!mergeBuild || run.event !== "push" || !run.definitionPath) {
        enrichedRuns.push(run);
        continue;
      }
      const definitionKey = JSON.stringify([run.headSha, run.definitionPath]);
      if (!attempted.has(definitionKey) && attempted.size < 2) {
        attempted.add(definitionKey);
        try {
          const definition = await readPushDefinition(prefix, run, context.read);
          if (definition) {definitions.set(definitionKey, definition);}
        } catch (error) {
          sourceIssues.push(issueFor("workflows", error, request.signal));
        }
      }
      const definition = definitions.get(definitionKey);
      enrichedRuns.push(definition ? { ...run, definition } : run);
    }
    const deployments = mergeBuild && context.observeDeployments && request.includeDeployments === true && pr.mergedAt
      ? await readMergeDeployments(prefix, targetSha, pr.mergedAt, context)
      : undefined;
    if (deployments) {sourceIssues.push(...deployments.issues.map((issue): SnapshotIssue =>
      issue.code === "forbidden"
        ? { ...issue, code: "source_permission_missing", message: "Deployment reports are unavailable with the current GitHub permissions." }
        : issue
    ));}
    const stop = sourceIssues.find((issue) =>
      issue.code === "unauthorized" || issue.code === "forbidden" ||
      issue.code === "rate_limited" || issue.code === "aborted"
    );
    if (stop && (stop.code === "unauthorized" || stop.code === "forbidden" || stop.code === "rate_limited" || stop.code === "aborted"))
      {return { ok: false, error: { kind: stop.code, message: stop.message, retryAt: stop.retryAt } };}
    issues.push(...sourceIssues);
    // Recheck the current head using the same bounded client before publishing associated evidence.
    let headIssues: readonly SnapshotIssue[];
    let mergeStateConfirmed = false;
    if (mergeBuild) {
      const response = await verifyRead(`${prefix}/pulls/${pr.number}`);
      const current = mapPullRequest(response.body, request.repository);
      const raw = record(response.body);
      if (current.number !== pr.number) {throw new InvalidResponse();}
      headIssues = current.state === "merged" && current.baseBranch === board.defaultBranch &&
        typeof raw.merge_commit_sha === "string" && raw.merge_commit_sha.toLowerCase() === targetSha.toLowerCase()
        ? [] : [{ section: "head", code: "head_changed", message: "Merge commit evidence changed during the read.", retryAt: null }];
    } else {
      const response = await verifyRead(`${prefix}/pulls/${pr.number}`);
      const current = mapPullRequest(response.body, request.repository);
      const merge = mapMerge(response.body);
      if (current.number !== pr.number) {throw new InvalidResponse();}
      const unchanged = current.headSha === pr.headSha.toLowerCase() &&
        current.state === pr.state && current.baseBranch === pr.baseBranch &&
        current.draft === pr.draft;
      headIssues = unchanged ? [] : [{
        section: "head", code: "head_changed", message: "The pull request changed while loading.", retryAt: null,
      }];
      mergeStateConfirmed = unchanged && merge.mergeable === true &&
        merge.state.toLowerCase() === "clean" && pr.mergeable === true && pr.mergeState?.toLowerCase() === "clean";
    }
    issues.push(...headIssues);
    if (headIssues.length) {
      observed.delete(boardCiKey(pr));
      continue;
    }
    const coverage = runs.coverage === "unavailable" ? "unavailable"
      : runs.coverage === "complete" && expanded.coverage === "complete" && applicable.length === runs.items.length
        ? "complete" : "partial";
    const ci: BoardCi = { runs: enrichedRuns, coverage, observedAt: timestamp(context.now()), mergeStateConfirmed,
      ...(checkSources ? { checks: latestChecks([...checkSources.checks.items, ...checkSources.statuses.items]), checksCoverage: checksCoverage(checkSources) } : {}),
      ...(deployments ? { deployments: { items: deployments.items, coverage: deployments.coverage } } : {}) };
    enriched.set(pr.number, ci);
    observed.set(boardCiKey(pr), ci);
    visited.set(boardCiKey(pr), Date.parse(ci.observedAt ?? board.generatedAt));
  }
  request.signal?.throwIfAborted();
  // Limit retained payloads independently of scheduling metadata; old visits still advance fairness.
  const retained = [...observed.entries()].sort((a, b) => Date.parse(b[1].observedAt ?? "") - Date.parse(a[1].observedAt ?? "")).slice(0, 32);
  save({ repositoryId: board.repositoryId, observed: new Map(retained), visited });
  return { ok: true, value: {
    ...board,
    // The observation includes job reads that finish after the inventory request.
    generatedAt: timestamp(context.now()),
    pullRequests: board.pullRequests.map((pr) => {
      const ci = enriched.get(pr.number);
      if (ci) {return { ...pr, ci };}
      const old = observed.get(boardCiKey(pr));
      // A prior tick cannot prove a run is still running or that a new attempt has not begun.
      return old ? { ...pr, ci: { ...old, stale: true, coverage: "partial", mergeStateConfirmed: false, checks: [], checksCoverage: "unavailable", runs: old.runs.filter((run) => run.status === "completed") } } : pr;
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
  const sources = coordinateSources(options);
  const createRead = createRequestClient(sources, now);
  const context = (budget: number, signal?: AbortSignal): ReaderContext => ({
    ...limits,
    observeDeployments: options.observeDeployments === true,
    now,
    read: createRead(budget, signal),
    ...(signal ? { signal } : {}),
  });
  const repositoryBoard = createRepositoryBoardReaderFromSources(sources);
  const boardStates = new Map<string, BoardCiState>();
  const boardGenerations = new Map<string, object>();
  return {
    list: (request) => listPullRequests(request, context(1, request.signal)),
    // Reserve the final request for head verification within the same total limit.
    get: (request) =>
      getPullRequest(request, context(99, request.signal), createRead(1, request.signal)),
    repositoryBoard: async (request) => {
      if (request.includeDeployments !== undefined && typeof request.includeDeployments !== "boolean")
        {return invalidRequest();}
      const key = JSON.stringify([request.repository.owner.toLowerCase(), request.repository.repo.toLowerCase(), request.includeDeployments === true]);
      const generation = {};
      boardGenerations.set(key, generation);
      try {
        // One budget across all REST workflow reads and final head checks in this slice.
        const result = await readBoardCi(request, repositoryBoard, context(56, request.signal), createRead(4, request.signal), boardStates.get(key), (state) => {
          if (boardGenerations.get(key) !== generation) {return;}
          // Most hosts use one reader per grant; bound generic multi-repository consumers too.
          boardStates.delete(key);
          boardStates.set(key, state);
          if (boardStates.size > 8) {boardStates.delete(boardStates.keys().next().value!);}
        });
        if (!result.ok && boardGenerations.get(key) === generation) {boardStates.delete(key);}
        return result;
      } catch (error) {
        if (boardGenerations.get(key) === generation) {boardStates.delete(key);}
        return { ok: false, error: safeError(error, request.signal) };
      } finally {
        if (boardGenerations.get(key) === generation) {boardGenerations.delete(key);}
      }
    },
  };
}
