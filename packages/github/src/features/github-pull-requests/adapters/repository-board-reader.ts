import type {
  ReaderResult,
  RepositoryBoardPullRequest,
  RepositoryBoardReadRequest,
  RepositoryBoardSnapshot,
  RepositoryBoardReader,
  SnapshotIssue,
} from "@pr-monitor/core";
import { safeError, rejectHttp } from "./errors.js";
import type { GitHubReaderOptions } from "./transport.js";
import {
  array,
  boolean,
  integer,
  InvalidResponse,
  optionalTimestamp,
  record,
  safeUrl,
  string,
  timestamp,
} from "./validation.js";
import { isRepositoryKey } from "./remote.js";
import { coordinateSources } from "./source-coordinator.js";

function boundedLimit(value: number | undefined, fallback: number, maximum: number): number {
  if (value === undefined) {return fallback;}
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum)
    {throw new RangeError("Repository board limit is invalid.");}
  return value;
}

function nullableString(value: unknown, maximum = 4096): string | null {
  return value === null || value === undefined ? null : string(value, maximum);
}

function nullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) {return null;}
  // GitHub legitimately returns zero additions, deletions and review threads.
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
    {throw new InvalidResponse();}
  return value;
}

function issue(section: SnapshotIssue["section"], code: SnapshotIssue["code"], message: string): SnapshotIssue {
  return { section, code, message, retryAt: null };
}

function graphqlRoot(body: unknown): { readonly data: Record<string, unknown>; readonly hasErrors: boolean } {
  const root = record(body);
  const errors = root.errors;
  return {
    data: record(root.data),
    hasErrors: Array.isArray(errors) && errors.length > 0,
  };
}

function mapInventoryPullRequest(value: unknown, repository: RepositoryBoardPullRequest["repository"]): RepositoryBoardPullRequest {
  const row = record(value);
  const state = row.state;
  if (state !== "OPEN" && state !== "CLOSED" && state !== "MERGED") {throw new InvalidResponse();}
  const headRepository = row.headRepository === null || row.headRepository === undefined ? null : record(row.headRepository);
  const author = row.author === null || row.author === undefined ? null : record(row.author);
  const mergeable =
    row.mergeable === "MERGEABLE" ? true : row.mergeable === "CONFLICTING" ? false : null;
  return {
    repository,
    number: integer(row.number),
    title: string(row.title, 1024),
    url: safeUrl(row.url) ?? "",
    author: author ? string(author.login, 100) : "deleted-user",
    headSha: string(row.headRefOid, 64),
    headBranch: string(row.headRefName, 512),
    baseBranch: string(row.baseRefName, 512),
    state: state === "OPEN" ? "open" : state === "MERGED" ? "merged" : "closed",
    draft: boolean(row.isDraft),
    createdAt: timestamp(row.createdAt),
    updatedAt: timestamp(row.updatedAt),
    nodeId: string(row.id, 256),
    headRepositoryId: headRepository ? nullableString(headRepository.id, 256) : null,
    headRepositoryFullName: headRepository ? nullableString(headRepository.nameWithOwner, 512) : null,
    baseSha: nullableString(row.baseRefOid, 64),
    closedAt: optionalTimestamp(row.closedAt),
    mergedAt: optionalTimestamp(row.mergedAt),
    mergeCommitSha:
      row.mergeCommit === null || row.mergeCommit === undefined
        ? null
        : nullableString(record(row.mergeCommit).oid, 64),
    additions: nullableNumber(row.additions),
    deletions: nullableNumber(row.deletions),
    changedFiles: nullableNumber(row.changedFiles),
    mergeable,
    mergeState: nullableString(row.mergeStateStatus, 64),
    queue: null,
    reviewThreads: [],
    reviewThreadCount: null,
    reviewThreadsComplete: false,
    timeline: [],
    timelineComplete: false,
  };
}

function mapQueue(value: unknown): RepositoryBoardPullRequest["queue"] {
  if (value === null || value === undefined) {return null;}
  const row = record(value);
  return {
    id: string(row.id, 256),
    position: nullableNumber(row.position),
    state: string(row.state, 64),
    estimatedTimeToMerge: nullableNumber(row.estimatedTimeToMerge),
  };
}

function mapReviewThreads(value: unknown): {
  readonly items: RepositoryBoardPullRequest["reviewThreads"];
  readonly count: number | null;
  readonly complete: boolean;
  readonly hasNextPage: boolean;
  readonly endCursor: string | null;
} {
  if (value === null || value === undefined)
    {return { items: [], count: null, complete: false, hasNextPage: false, endCursor: null };}
  const connection = record(value);
  const page = record(connection.pageInfo);
  const items = array(connection.nodes).map((node) => {
    const thread = record(node);
    const commentsConnection = record(thread.comments);
    const commentsPage = record(commentsConnection.pageInfo);
    const comments = array(commentsConnection.nodes).map((commentValue) => {
      const comment = record(commentValue);
      const author = comment.author === null ? null : record(comment.author);
      return {
        id: string(comment.id, 256),
        author: author ? string(author.login, 100) : "deleted-user",
        body: string(comment.body, 20_000),
        createdAt: timestamp(comment.createdAt),
        url: safeUrl(comment.url),
      };
    });
    const commentsComplete = commentsPage.hasNextPage === false;
    return {
      id: string(thread.id, 256),
      isResolved: boolean(thread.isResolved),
      isOutdated: boolean(thread.isOutdated),
      path: string(thread.path, 2048),
      line: nullableNumber(thread.line),
      comments,
      commentsComplete,
    };
  });
  const count = nullableNumber(connection.totalCount);
  const hasNextPage = page.hasNextPage === true;
  const complete = !hasNextPage && count !== null && count === items.length && items.every((thread) => thread.commentsComplete);
  return { items, count, complete, hasNextPage, endCursor: nullableString(page.endCursor, 512) };
}

function mapTimeline(value: unknown): {
  readonly items: RepositoryBoardPullRequest["timeline"];
  readonly complete: boolean;
  readonly startCursor: string | null;
} {
  if (value === null || value === undefined)
    {return { items: [], complete: false, startCursor: null };}
  const connection = record(value);
  const page = record(connection.pageInfo);
  const items = array(connection.nodes).map((eventValue) => {
    const event = record(eventValue);
    const type = string(event.__typename, 128);
    const actor = event.actor === null || event.actor === undefined ? null : record(event.actor);
    const kind: RepositoryBoardPullRequest["timeline"][number]["kind"] =
      type === "AddedToMergeQueueEvent" ? "enqueued" :
      type === "RemovedFromMergeQueueEvent" ? "ejected" :
      type === "MergedEvent" ? "merged" :
      type === "ClosedEvent" ? "closed" :
      type === "HeadRefForcePushedEvent" || type === "HeadRefDeletedEvent" ? "head-updated" :
      type === "ReadyForReviewEvent" ? "ready-for-review" :
      type === "ConvertToDraftEvent" ? "converted-to-draft" :
      "unknown";
    const after = event.afterCommit === null || event.afterCommit === undefined ? null : record(event.afterCommit);
    return {
      id: string(event.id, 256),
      kind,
      createdAt: timestamp(event.createdAt),
      actor: actor ? nullableString(actor.login, 100) : null,
      commitSha: after ? nullableString(after.oid, 64) : null,
      ref: nullableString(event.headRefName, 512),
      reason: nullableString(event.reason, 512),
    };
  });
  return { items, complete: page.hasPreviousPage === false, startCursor: nullableString(page.startCursor, 512) };
}

function mapDetails(
  pullRequest: RepositoryBoardPullRequest,
  value: unknown,
): { readonly value: RepositoryBoardPullRequest; readonly reviewComplete: boolean; readonly timelineComplete: boolean; readonly reviewAfter: string | null; readonly timelineBefore: string | null } {
  const row = record(value);
  const reviews = mapReviewThreads(row.reviewThreads);
  const timeline = mapTimeline(row.timelineItems);
  return {
    value: { ...pullRequest, queue: mapQueue(row.mergeQueueEntry), reviewThreads: reviews.items, reviewThreadCount: reviews.count, reviewThreadsComplete: reviews.complete, timeline: timeline.items, timelineComplete: timeline.complete },
    reviewComplete: reviews.complete,
    timelineComplete: timeline.complete,
    reviewAfter: reviews.complete ? null : reviews.endCursor,
    timelineBefore: timeline.complete ? null : timeline.startCursor,
  };
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) {result.push(items.slice(index, index + size));}
  return result;
}

function compareUpdated(a: RepositoryBoardPullRequest, b: RepositoryBoardPullRequest): number {
  return Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || a.number - b.number;
}

/** Complete open inventory plus bounded recently updated closed/merged history. */
export function createRepositoryBoardReader(options: GitHubReaderOptions): RepositoryBoardReader {
  return createRepositoryBoardReaderFromSources(coordinateSources(options));
}

/** Internal composition entrypoint for the REST/GraphQL shared grant coordinator. */
export function createRepositoryBoardReaderFromSources(options: GitHubReaderOptions): RepositoryBoardReader {
  const now = options.now ?? (() => new Date().toISOString());
  const maxPages = boundedLimit(options.maxBoardPages, 20, 40);
  const maxCalls = boundedLimit(options.maxBoardGraphQLCalls, 40, 40);
  const maxDetails = boundedLimit(options.maxBoardDetails, 900, 900);
  const maxReviewPages = boundedLimit(options.maxReviewPages, 10, 20);
  const maxTimelinePages = boundedLimit(options.maxTimelinePages, 5, 20);
  const graphql = options.graphql ?? options.transport.graphql;
  return {
    async read(request: RepositoryBoardReadRequest): Promise<ReaderResult<RepositoryBoardSnapshot>> {
      if (!isRepositoryKey(request.repository) || !Number.isFinite(Date.parse(request.windowStart)))
        {return { ok: false, error: { kind: "invalid_request", message: "A valid repository and history window are required.", retryAt: null } };}
      if (!graphql)
        {return { ok: false, error: { kind: "unknown", message: "Repository-level GitHub reads are unavailable in this host.", retryAt: null } };}
      const issues: SnapshotIssue[] = [];
      let remainingCalls = maxCalls;
      let repositoryId: string | null = null;
      let defaultBranch: string | null = null;
      let openCoverage: "complete" | "partial" | "unavailable" = "complete";
      let historyCoverage: "complete" | "partial" | "unavailable" = "complete";
      const inventory = new Map<string, RepositoryBoardPullRequest>();
      const readState = async (states: readonly string[], history: boolean) => {
        let after: string | null = null;
        let complete = false;
        for (let page = 1; page <= maxPages; page++) {
          request.signal?.throwIfAborted();
          if (remainingCalls === 0) {
            issues.push(issue("repository", "truncated", "The repository GraphQL request budget was reached."));
            break;
          }
          remainingCalls--;
          const response = await graphql({
            operation: "repository-board-inventory",
            variables: { owner: request.repository.owner, name: request.repository.repo, states, first: 100, after },
            ...(request.signal ? { signal: request.signal } : {}),
          });
          if (response.status !== 200) {rejectHttp(response, timestamp(now()));}
          const root = graphqlRoot(response.body);
          const repository = record(root.data.repository);
          const id = string(repository.id, 256);
          if (!id) {throw new InvalidResponse();}
          if (repositoryId !== null && repositoryId !== id) {throw new InvalidResponse();}
          repositoryId = id;
          const defaultRef = repository.defaultBranchRef;
          if (defaultRef !== null && defaultRef !== undefined) {defaultBranch = string(record(defaultRef).name, 512);}
          const connection = record(repository.pullRequests);
          const nodes = array(connection.nodes).map((node) => mapInventoryPullRequest(node, request.repository));
          for (const pr of nodes) {
            if (!history || Date.parse(pr.updatedAt) >= Date.parse(request.windowStart))
              {inventory.set(pr.nodeId, { ...pr, repository: request.repository });}
          }
          if (root.hasErrors) {
            issues.push(issue("repository", "unknown", "GitHub returned incomplete repository inventory data."));
            if (history) {historyCoverage = "partial";} else {openCoverage = "partial";}
          }
          const pageInfo = record(connection.pageInfo);
          const hasNext = pageInfo.hasNextPage === true;
          const cursor = nullableString(pageInfo.endCursor, 512);
          if (history && nodes.some((pr) => Date.parse(pr.updatedAt) < Date.parse(request.windowStart))) {
            complete = true;
            break;
          }
          if (!hasNext) {
            complete = true;
            break;
          }
          if (!cursor || cursor === after) {
            issues.push(issue("repository", "truncated", "GitHub pagination did not advance; some pull requests are not shown."));
            break;
          }
          after = cursor;
          if (page === maxPages)
            {issues.push(issue("repository", "truncated", "The repository inventory page limit was reached."));}
        }
        if (!complete) {
          if (history) {historyCoverage = "partial";} else {openCoverage = "partial";}
        }
      };
      try {
        await readState(["OPEN"], false);
        await readState(["CLOSED", "MERGED"], true);
        const listed = [...inventory.values()].sort(compareUpdated);
        const detailCoverage: { metadata: "complete" | "partial" | "unavailable"; reviews: "complete" | "partial" | "unavailable"; timeline: "complete" | "partial" | "unavailable" } = {
          metadata: "complete",
          reviews: "complete",
          timeline: "complete",
        };
        const detailTargets = listed.slice(0, Math.min(maxDetails, remainingCalls * 10));
        if (detailTargets.length < listed.length) {
          detailCoverage.metadata = "partial";
          detailCoverage.reviews = "partial";
          detailCoverage.timeline = "partial";
          issues.push(issue("repository", "truncated", "The repository detail budget was reached; remaining rows have partial metadata."));
        }
        const cursors = new Map<string, { reviewAfter: string | null; timelineBefore: string | null; reviewPages: number; timelinePages: number; trustworthy: boolean }>();
        const detailsBatches = chunks(detailTargets, 10);
        for (let start = 0; start < detailsBatches.length; start += 3) {
          const batchResults = await Promise.all(detailsBatches.slice(start, start + 3).map(async (batch) => {
            remainingCalls--;
            const response = await graphql({
              operation: "repository-board-details",
              variables: { ids: batch.map((pr) => pr.nodeId) },
              ...(request.signal ? { signal: request.signal } : {}),
            });
            if (response.status !== 200) {rejectHttp(response, timestamp(now()));}
            const root = graphqlRoot(response.body);
            const nodes = array(root.data.nodes);
            const byId = new Map(nodes.flatMap((node) => {
              if (node === null || node === undefined) {return [];}
              const row = record(node);
              return [[string(row.id, 256), row] as const];
            }));
            return { batch, byId, hasErrors: root.hasErrors };
          }));
          for (const result of batchResults) {
            if (result.hasErrors) {
              detailCoverage.metadata = "partial";
              detailCoverage.reviews = "partial";
              detailCoverage.timeline = "partial";
              issues.push(issue("reviews", "unknown", "Some pull-request review or timeline details could not be read."));
            }
            for (const pr of result.batch) {
              const node = result.byId.get(pr.nodeId);
              if (!node) {
                detailCoverage.metadata = "partial";
                detailCoverage.reviews = "partial";
                detailCoverage.timeline = "partial";
                issues.push(issue("repository", "truncated", "A pull request detail record was missing from the repository response."));
                continue;
              }
              const detail = mapDetails(pr, node);
              inventory.set(pr.nodeId, result.hasErrors ? { ...detail.value, reviewThreadsComplete: false, timelineComplete: false } : detail.value);
              cursors.set(pr.nodeId, {
                reviewAfter: detail.reviewAfter,
                timelineBefore: detail.timelineBefore,
                reviewPages: 1,
                timelinePages: 1,
                trustworthy: !result.hasErrors,
              });
            }
          }
        }
        for (let round = 0; remainingCalls > 0 && round < Math.max(maxReviewPages, maxTimelinePages); round++) {
          const pending = [...cursors.entries()].filter(([, cursor]) => cursor.reviewAfter || cursor.timelineBefore);
          if (pending.length === 0) {break;}
          for (let offset = 0; remainingCalls > 0 && offset < pending.length; offset += 3) {
            const batch = pending.slice(offset, offset + Math.min(3, remainingCalls));
            const results = await Promise.all(batch.map(async ([id, cursor]) => {
              const includeReview = cursor.reviewAfter !== null && cursor.reviewPages < maxReviewPages;
              const includeTimeline = cursor.timelineBefore !== null && cursor.timelinePages < maxTimelinePages;
              if (!includeReview && !includeTimeline)
                {return { id, cursor, includeReview, includeTimeline, node: null, hasErrors: false };}
              remainingCalls--;
              const response = await graphql({
                operation: "repository-board-continuation",
                variables: {
                  id,
                  reviewAfter: cursor.reviewAfter,
                  timelineBefore: cursor.timelineBefore,
                  includeReview,
                  includeTimeline,
                },
                ...(request.signal ? { signal: request.signal } : {}),
              });
              if (response.status !== 200) {rejectHttp(response, timestamp(now()));}
              const root = graphqlRoot(response.body);
              const node = root.data.node;
              return { id, cursor, includeReview, includeTimeline, node: node ? record(node) : null, hasErrors: root.hasErrors };
            }));
            for (const result of results) {
              const existing = inventory.get(result.id);
              if (!existing) {continue;}
              const nextCursor = { ...result.cursor };
              if (result.hasErrors) {
                nextCursor.trustworthy = false;
                detailCoverage.reviews = "partial";
                detailCoverage.timeline = "partial";
                inventory.set(result.id, { ...existing, reviewThreadsComplete: false, timelineComplete: false });
                issues.push(issue("reviews", "unknown", "Some review or timeline continuation pages could not be read."));
              }
              if (!result.includeReview && result.cursor.reviewAfter) {
                detailCoverage.reviews = "partial";
                nextCursor.reviewAfter = null;
                issues.push(issue("reviews", "truncated", "Review thread pagination reached its configured page limit."));
              }
              if (!result.includeTimeline && result.cursor.timelineBefore) {
                detailCoverage.timeline = "partial";
                nextCursor.timelineBefore = null;
                issues.push(issue("timeline", "truncated", "Timeline pagination reached its configured page limit."));
              }
              if (result.node && result.includeReview) {
                const page = mapReviewThreads(result.node.reviewThreads);
                const merged = new Map(existing.reviewThreads.map((thread) => [thread.id, thread]));
                for (const thread of page.items) {
                  const previous = merged.get(thread.id);
                  merged.set(thread.id, previous ? {
                    ...previous,
                    ...thread,
                    comments: [...new Map([...previous.comments, ...thread.comments].map((comment) => [comment.id, comment])).values()],
                    commentsComplete: previous.commentsComplete && thread.commentsComplete,
                  } : thread);
                }
                const reviewThreads = [...merged.values()];
                const complete = nextCursor.trustworthy && !page.hasNextPage && page.count !== null && page.count === reviewThreads.length;
                inventory.set(result.id, {
                  ...inventory.get(result.id)!,
                  reviewThreads,
                  reviewThreadCount: page.count ?? existing.reviewThreadCount,
                  reviewThreadsComplete: complete,
                });
                nextCursor.reviewAfter = complete ? null : page.endCursor;
                nextCursor.reviewPages += 1;
                if (!complete && (!page.endCursor || page.endCursor === result.cursor.reviewAfter || nextCursor.reviewPages >= maxReviewPages)) {
                  detailCoverage.reviews = "partial";
                  nextCursor.reviewAfter = null;
                  issues.push(issue("reviews", "truncated", "Review thread pagination reached its safe limit or did not advance."));
                }
              }
              if (result.node && result.includeTimeline) {
                const page = mapTimeline(result.node.timelineItems);
                const merged = new Map(existing.timeline.map((event) => [event.id, event]));
                for (const event of page.items) {merged.set(event.id, event);}
                const timeline = [...merged.values()].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
                inventory.set(result.id, { ...inventory.get(result.id)!, timeline, timelineComplete: nextCursor.trustworthy && page.complete });
                nextCursor.timelineBefore = page.complete ? null : page.startCursor;
                nextCursor.timelinePages += 1;
                if (!page.complete && (!page.startCursor || page.startCursor === result.cursor.timelineBefore || nextCursor.timelinePages >= maxTimelinePages)) {
                  detailCoverage.timeline = "partial";
                  nextCursor.timelineBefore = null;
                  issues.push(issue("timeline", "truncated", "Timeline pagination reached its safe limit or did not advance."));
                }
              }
              if (!result.node && (result.includeReview || result.includeTimeline)) {
                detailCoverage.metadata = "partial";
                detailCoverage.reviews = "partial";
                detailCoverage.timeline = "partial";
                nextCursor.reviewAfter = null;
                nextCursor.timelineBefore = null;
              }
              cursors.set(result.id, nextCursor);
            }
          }
        }
        if (remainingCalls === 0 && [...cursors.values()].some((cursor) => cursor.reviewAfter || cursor.timelineBefore))
          {issues.push(issue("repository", "truncated", "The repository GraphQL continuation budget was reached."));}
        const finalRows = [...inventory.values()];
        detailCoverage.reviews = detailCoverage.reviews === "partial" || finalRows.some((pr) => !pr.reviewThreadsComplete) ? "partial" : "complete";
        detailCoverage.timeline = detailCoverage.timeline === "partial" || finalRows.some((pr) => !pr.timelineComplete) ? "partial" : "complete";
        return {
          ok: true,
          value: {
            repository: request.repository,
            repositoryId: repositoryId ?? "",
            defaultBranch,
            windowStart: timestamp(request.windowStart),
            generatedAt: timestamp(now()),
            pullRequests: [...inventory.values()].sort(compareUpdated),
            coverage: {
              openPullRequests: openCoverage,
              historyPullRequests: historyCoverage,
              metadata: detailCoverage.metadata,
              reviewThreads: detailCoverage.reviews,
              timeline: detailCoverage.timeline,
            },
            issues,
          },
        };
      } catch (error) {
        const safe = safeError(error, request.signal);
        return { ok: false, error: safe };
      }
    },
  };
}
