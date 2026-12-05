import type { RepositoryBoardPullRequest, SnapshotIssue } from "@pr-monitor/core";
import { InvalidResponse, record, string } from "./validation.js";

export function boundedLimit(value: number | undefined, fallback: number, maximum: number): number {
  if (value === undefined) {
    return fallback;
  }
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum) {
    throw new RangeError("Repository board limit is invalid.");
  }
  return value;
}

export function nullableString(value: unknown, maximum = 4096): string | null {
  return value === null || value === undefined ? null : string(value, maximum);
}

export function nullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  // GitHub legitimately returns zero additions, deletions and review threads.
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new InvalidResponse();
  }
  return value;
}

export function issue(
  section: SnapshotIssue["section"],
  code: SnapshotIssue["code"],
  message: string,
): SnapshotIssue {
  return { section, code, message, retryAt: null };
}

export function graphqlRoot(body: unknown): {
  readonly data: Record<string, unknown>;
  readonly hasErrors: boolean;
} {
  const root = record(body);
  const errors = root.errors;
  return {
    data: record(root.data),
    hasErrors: Array.isArray(errors) && errors.length > 0,
  };
}

export function chunks<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}

export function compareUpdated(
  a: RepositoryBoardPullRequest,
  b: RepositoryBoardPullRequest,
): number {
  return Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || a.number - b.number;
}
