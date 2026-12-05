import { hasText } from "./validation.js";
import type { Coverage, SnapshotIssue } from "@pr-monitor/core";
import { header, safeError, SourceFailure } from "./errors.js";
import { responseItems } from "./mapping.js";
import type { Read } from "./request-client.js";

export interface SourceItems<T> {
  readonly items: readonly T[];
  readonly coverage: Coverage;
  readonly issues: readonly SnapshotIssue[];
}
export interface ReadContext {
  readonly read: Read;
  readonly maxPages: number;
  readonly signal?: AbortSignal;
}
interface Query<T> {
  readonly section: SnapshotIssue["section"];
  readonly path: string;
  readonly map: (value: unknown) => T;
  readonly key?: string;
}

export function truncated(section: SnapshotIssue["section"]): SnapshotIssue {
  return {
    section,
    code: "truncated",
    message: "The configured read limit was reached; some data is not shown.",
    retryAt: null,
  };
}

export function issueFor(
  section: SnapshotIssue["section"],
  error: unknown,
  signal?: AbortSignal,
): SnapshotIssue {
  if (error instanceof SourceFailure && error.truncated) {
    return truncated(section);
  }
  const safe = safeError(error, signal);
  return { section, code: safe.kind, message: safe.message, retryAt: safe.retryAt };
}

export async function readPages<T>(query: Query<T>, context: ReadContext): Promise<SourceItems<T>> {
  const items: T[] = [];
  let expectedTotal: number | null = null;
  const seen = new Set<string>();
  const repeats = { observed: false };
  try {
    for (let page = 1; page <= context.maxPages; page++) {
      const response = await context.read(
        `${query.path}${query.path.includes("?") ? "&" : "?"}per_page=100&page=${page}`,
      );
      const batch = responseItems(response.body, query.key);
      if (hasText(query.key) && response.body !== null && typeof response.body === "object") {
        const total = (response.body as Record<string, unknown>).total_count;
        if (typeof total === "number" && Number.isSafeInteger(total) && total >= 0) {
          expectedTotal = Math.max(expectedTotal ?? 0, total);
        }
      }
      const unique = batch.filter((raw) => {
        if (!(raw !== null) || typeof raw !== "object") {
          return true;
        }
        const id = (raw as Record<string, unknown>).id;
        if (typeof id !== "number" && typeof id !== "string") {
          return true;
        }
        const key = JSON.stringify([typeof id, id]);
        if (seen.has(key)) {
          repeats.observed = true;
          return false;
        }
        seen.add(key);
        return true;
      });
      items.push(...unique.map(query.map));
      // A repeated whole page cannot advance coverage, even when GitHub returns Link: next.
      if (batch.length && !unique.length) {
        return { items, coverage: "partial", issues: [truncated(query.section)] };
      }
      const more = /;\s*rel="?next"?/.test(header(response, "link") ?? "") || batch.length === 100;
      if (!more) {
        return repeats.observed || (expectedTotal !== null && items.length < expectedTotal)
          ? { items, coverage: "partial", issues: [truncated(query.section)] }
          : { items, coverage: "complete", issues: [] };
      }
    }
    return { items, coverage: "partial", issues: [truncated(query.section)] };
  } catch (error) {
    return {
      items,
      coverage: items.length ? "partial" : "unavailable",
      issues: [issueFor(query.section, error, context.signal)],
    };
  }
}
