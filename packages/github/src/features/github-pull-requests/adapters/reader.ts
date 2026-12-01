import type { PullRequestReaderWithBoard } from "@pr-monitor/core";
import type { GitHubReaderOptions } from "./transport.js";
import type { ReaderContext } from "./reader-context.js";
import { limit, invalidRequest } from "./reader-context.js";
import { coordinateSources } from "./source-coordinator.js";
import { createRequestClient } from "./request-client.js";
import { createRepositoryBoardReaderFromSources } from "./repository-board-reader.js";
import { listPullRequests, getPullRequest } from "./pull-request-reader.js";
import { readBoardCi } from "./board-ci.js";
import type { BoardCiState } from "./board-ci-types.js";
import { safeError } from "./errors.js";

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
  return {
    list: (request) => listPullRequests(request, context(1, request.signal)),
    // Reserve the final request for head verification within the same total limit.
    get: (request) =>
      getPullRequest(request, context(99, request.signal), createRead(1, request.signal)),
    repositoryBoard: createBoardAccessor(repositoryBoard, context, createRead),
  };
}

function createBoardAccessor(
  repositoryBoard: ReturnType<typeof createRepositoryBoardReaderFromSources>,
  context: (budget: number, signal?: AbortSignal) => ReaderContext,
  createRead: ReturnType<typeof createRequestClient>,
): NonNullable<PullRequestReaderWithBoard["repositoryBoard"]> {
  const boardStates = new Map<string, BoardCiState>();
  const boardGenerations = new Map<string, object>();
  return async (request) => {
    if (
      request.includeDeployments !== undefined &&
      typeof request.includeDeployments !== "boolean"
    ) {
      return invalidRequest();
    }
    const key = JSON.stringify([
      request.repository.owner.toLowerCase(),
      request.repository.repo.toLowerCase(),
      request.includeDeployments === true,
    ]);
    const generation = {};
    boardGenerations.set(key, generation);
    try {
      // One budget across all REST workflow reads and final head checks in this slice.
      const result = await readBoardCi(request, {
        inventory: repositoryBoard,
        reader: context(56, request.signal),
        verifyRead: createRead(4, request.signal),
        previous: boardStates.get(key),
        save: (state) => {
          if (boardGenerations.get(key) !== generation) {
            return;
          }
          // Most hosts use one reader per grant; bound generic multi-repository consumers too.
          boardStates.delete(key);
          boardStates.set(key, state);
          if (boardStates.size > 8) {
            boardStates.delete(boardStates.keys().next().value!);
          }
        },
      });
      if (!result.ok && boardGenerations.get(key) === generation) {
        boardStates.delete(key);
      }
      return result;
    } catch (error) {
      if (boardGenerations.get(key) === generation) {
        boardStates.delete(key);
      }
      return { ok: false, error: safeError(error, request.signal) };
    } finally {
      if (boardGenerations.get(key) === generation) {
        boardGenerations.delete(key);
      }
    }
  };
}
