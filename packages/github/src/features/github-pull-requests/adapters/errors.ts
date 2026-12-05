import type { ReaderError } from "@pr-monitor/core";
import { InvalidResponse } from "./validation.js";
import type { GitHubResponse } from "./transport.js";

export class SourceFailure extends Error {
  readonly safe: ReaderError;
  readonly truncated: boolean;
  constructor(safe: ReaderError, truncated = false) {
    super(safe.message);
    this.safe = safe;
    this.truncated = truncated;
  }
}

export function safeError(error: unknown, signal?: AbortSignal): ReaderError {
  if (error instanceof SourceFailure) {
    return error.safe;
  }
  if (signal?.aborted === true) {
    return { kind: "aborted", message: "The request was cancelled.", retryAt: null };
  }
  if (error instanceof InvalidResponse) {
    return { kind: "invalid_response", message: error.message, retryAt: null };
  }
  return {
    kind: "offline",
    message: "GitHub could not be reached. Check the connection or GitHub CLI authentication.",
    retryAt: null,
  };
}

export function header(response: GitHubResponse, name: string): string | undefined {
  const entry = Object.entries(response.headers).find(([key]) => key.toLowerCase() === name);
  return entry?.[1];
}

export function rejectHttp(response: GitHubResponse, now: string): never {
  const retrySeconds = Number(header(response, "retry-after"));
  const resetSeconds = Number(header(response, "x-ratelimit-reset"));
  const retryDate = Number.isFinite(retrySeconds)
    ? NaN
    : Date.parse(header(response, "retry-after") ?? "");
  const epochs = [
    Number.isFinite(retrySeconds) && retrySeconds > 0 ? Date.parse(now) + retrySeconds * 1000 : NaN,
    Number.isFinite(resetSeconds) && resetSeconds > 0 ? resetSeconds * 1000 : NaN,
    retryDate,
  ].filter((value) => Number.isFinite(value) && value > Date.parse(now) && value < 8.64e15);
  const epoch = epochs.length ? Math.max(...epochs) : NaN;
  const retryAt =
    Number.isFinite(epoch) && Math.abs(epoch) < 8.64e15 ? new Date(epoch).toISOString() : null;
  if (
    response.status === 429 ||
    (response.status === 403 &&
      (header(response, "x-ratelimit-remaining") === "0" ||
        header(response, "retry-after") !== undefined))
  ) {
    throw new SourceFailure({
      kind: "rate_limited",
      message: "GitHub rate limit reached. Wait before refreshing.",
      retryAt,
    });
  }
  const kind =
    response.status === 401
      ? "unauthorized"
      : response.status === 403
        ? "forbidden"
        : response.status === 404
          ? "not_found"
          : "unknown";
  const message =
    kind === "unauthorized"
      ? "GitHub authentication is missing or expired."
      : kind === "forbidden"
        ? "The GitHub account cannot read this resource."
        : kind === "not_found"
          ? "The repository or pull request is unavailable to this account."
          : "GitHub could not complete the request.";
  throw new SourceFailure({ kind, message, retryAt: null });
}
