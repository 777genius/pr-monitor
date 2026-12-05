import type { Check, WorkflowRun, Review, ReaderResult } from "@pr-monitor/core";
import type { ReadContext, SourceItems } from "./pagination.js";

export interface ReaderContext extends ReadContext {
  readonly now: () => string;
  readonly maxRuns: number;
  readonly maxAttempts: number;
  readonly observeDeployments: boolean;
  readonly expectedRepositoryId?: string;
}

export interface Sources {
  readonly checks: SourceItems<Check>;
  readonly statuses: SourceItems<Check>;
  readonly workflows: SourceItems<WorkflowRun>;
  readonly reviews: SourceItems<Review>;
}

export function limit(value: number | undefined, fallback: number, maximum: number): number {
  if (value === undefined) {
    return fallback;
  }
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum) {
    throw new RangeError(`Limit must be between 1 and ${maximum}.`);
  }
  return value;
}

export function invalidRequest(): ReaderResult<never> {
  return {
    ok: false,
    error: {
      kind: "invalid_request",
      message: "A valid GitHub repository and pull request number are required.",
      retryAt: null,
    },
  };
}
