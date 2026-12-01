import type {
  ReaderResult,
  RepositoryBoardReadRequest,
  RepositoryBoardReader,
  RepositoryBoardSnapshot,
} from "@pr-monitor/core";
import type { GitHubReaderOptions } from "./transport.js";
import type { BoardContext, BoardState } from "./board-context.js";
import { coordinateSources } from "./source-coordinator.js";
import { boundedLimit, compareUpdated } from "./board-values.js";
import { readInventory } from "./board-inventory.js";
import { readDetails } from "./board-details.js";
import { continueDetails } from "./board-continuation.js";
import { timestamp } from "./validation.js";
import { isRepositoryKey } from "./remote.js";
import { safeError } from "./errors.js";
import { assertRepositoryIdentity } from "./repository-binding.js";

function snapshot(context: BoardContext, state: BoardState): RepositoryBoardSnapshot {
  const { request, now } = context;
  const rows = [...state.inventory.values()].toSorted(compareUpdated);
  return {
    repository: request.repository,
    repositoryId: state.repositoryId ?? "",
    defaultBranch: state.defaultBranch,
    windowStart: timestamp(request.windowStart),
    generatedAt: timestamp(now()),
    pullRequests: rows,
    coverage: {
      openPullRequests: state.openCoverage,
      historyPullRequests: state.historyCoverage,
      metadata: state.detailCoverage.metadata,
      reviewThreads:
        state.detailCoverage.reviews === "partial" || rows.some((pr) => !pr.reviewThreadsComplete)
          ? "partial"
          : "complete",
      timeline:
        state.detailCoverage.timeline === "partial" || rows.some((pr) => !pr.timelineComplete)
          ? "partial"
          : "complete",
    },
    issues: state.issues,
  };
}

async function readBoard(
  context: BoardContext,
  maxCalls: number,
): Promise<ReaderResult<RepositoryBoardSnapshot>> {
  const state: BoardState = {
    remainingCalls: maxCalls,
    repositoryId: null,
    defaultBranch: null,
    openCoverage: "complete",
    historyCoverage: "complete",
    inventory: new Map(),
    issues: [],
    detailCoverage: { metadata: "complete", reviews: "complete", timeline: "complete" },
    cursors: new Map(),
  };
  try {
    assertRepositoryIdentity(context.expectedRepositoryId, context.expectedRepositoryId);
    await readInventory(context, state, ["OPEN"], false);
    await readInventory(context, state, ["CLOSED", "MERGED"], true);
    await readDetails(context, state);
    await continueDetails(context, state);
    return { ok: true, value: snapshot(context, state) };
  } catch (error) {
    return { ok: false, error: safeError(error, context.request.signal) };
  }
}

/** Complete open inventory plus bounded recently updated closed/merged history. */
export function createRepositoryBoardReader(options: GitHubReaderOptions): RepositoryBoardReader {
  return createRepositoryBoardReaderFromSources(coordinateSources(options));
}

/** Internal composition entrypoint for the REST/GraphQL shared grant coordinator. */
export function createRepositoryBoardReaderFromSources(
  options: GitHubReaderOptions,
): RepositoryBoardReader {
  const now = options.now ?? (() => new Date().toISOString());
  const expectedRepositoryId = options.expectedRepositoryId;
  const maxCalls = boundedLimit(options.maxBoardGraphQLCalls, 40, 40);
  const limits = {
    maxPages: boundedLimit(options.maxBoardPages, 20, 40),
    maxDetails: boundedLimit(options.maxBoardDetails, 900, 900),
    maxReviewPages: boundedLimit(options.maxReviewPages, 10, 20),
    maxTimelinePages: boundedLimit(options.maxTimelinePages, 5, 20),
  };
  const graphql = options.graphql ?? options.transport.graphql;
  return {
    read(request: RepositoryBoardReadRequest): Promise<ReaderResult<RepositoryBoardSnapshot>> {
      if (
        !isRepositoryKey(request.repository) ||
        !Number.isFinite(Date.parse(request.windowStart))
      ) {
        return Promise.resolve({
          ok: false,
          error: {
            kind: "invalid_request",
            message: "A valid repository and history window are required.",
            retryAt: null,
          },
        });
      }
      if (!graphql) {
        return Promise.resolve({
          ok: false,
          error: {
            kind: "unknown",
            message: "Repository-level GitHub reads are unavailable in this host.",
            retryAt: null,
          },
        });
      }
      return readBoard(
        {
          request,
          graphql,
          now,
          ...limits,
          ...(expectedRepositoryId !== undefined ? { expectedRepositoryId } : {}),
        },
        maxCalls,
      );
    },
  };
}
