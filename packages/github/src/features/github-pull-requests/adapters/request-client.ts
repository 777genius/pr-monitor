import type { ReaderError } from "@pr-monitor/core";
import { header, rejectHttp, SourceFailure } from "./errors.js";
import type { GitHubReaderOptions, GitHubResponse } from "./transport.js";
import { InvalidResponse, timestamp } from "./validation.js";

export type Read = (path: string) => Promise<GitHubResponse>;
interface Cached {
  readonly etag: string;
  readonly response: GitHubResponse;
}
interface ClientState {
  readonly cache: Map<string, Cached>;
  cooldown: ReaderError | null;
}

function handleFailure(response: GitHubResponse, state: ClientState, now: string): never {
  if ([401, 403, 404].includes(response.status)) {
    state.cache.clear();
  }
  try {
    rejectHttp(response, now);
  } catch (error) {
    if (error instanceof SourceFailure && error.safe.kind === "rate_limited") {
      const next: ReaderError = {
        ...error.safe,
        retryAt: error.safe.retryAt ?? new Date(Date.parse(now) + 60_000).toISOString(),
      };
      if (
        state.cooldown?.retryAt === null ||
        state.cooldown === null ||
        Date.parse(state.cooldown.retryAt) < Date.parse(next.retryAt ?? now)
      ) {
        state.cooldown = next;
      }
      throw new SourceFailure(state.cooldown);
    }
    throw error;
  }
}

function remember(path: string, response: GitHubResponse, cache: Map<string, Cached>): void {
  const etag = header(response, "etag");
  if (etag === undefined || etag.length === 0 || etag.length > 512) {
    cache.delete(path);
    return;
  }
  if (cache.size >= 96) {
    const first = cache.keys().next().value;
    if (first !== undefined) {
      cache.delete(first);
    }
  }
  cache.set(path, { etag, response });
}

/** Cache lifetime is exactly one host authorization scope. Every hit is revalidated with GitHub. */
export function createRequestClient(
  options: GitHubReaderOptions,
  now: () => string,
): (budget: number, signal?: AbortSignal) => Read {
  const state: ClientState = { cache: new Map(), cooldown: null };
  return (budget, signal) => {
    let remaining = budget;
    return async (path) => {
      signal?.throwIfAborted();
      const at = timestamp(now());
      if (
        state.cooldown !== null &&
        state.cooldown.retryAt !== null &&
        Date.parse(state.cooldown.retryAt) > Date.parse(at)
      ) {
        throw new SourceFailure(state.cooldown);
      }
      if (--remaining < 0) {
        throw new SourceFailure(
          { kind: "unknown", message: "The configured request budget was reached.", retryAt: null },
          true,
        );
      }
      const cached = state.cache.get(path);
      const headers: Record<string, string> = {
        accept: "application/vnd.github+json",
        "x-github-api-version": "2026-03-10",
      };
      if (cached) {
        headers["if-none-match"] = cached.etag;
      }
      const response = await options.transport({ path, headers, ...(signal ? { signal } : {}) });
      signal?.throwIfAborted();
      if (response.status === 304) {
        if (!cached) {
          throw new InvalidResponse();
        }
        return cached.response;
      }
      if (response.status !== 200) {
        handleFailure(response, state, timestamp(now()));
      }
      remember(path, response, state.cache);
      return response;
    };
  };
}
