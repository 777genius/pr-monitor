import { hasText, timestamp } from "./validation.js";
import type { ReaderError } from "@pr-monitor/core";
import { header, rejectHttp, SourceFailure } from "./errors.js";
import type {
  GitHubGraphQLTransport,
  GitHubReaderOptions,
  GitHubResponse,
  GitHubTransport,
} from "./transport.js";

const MAX_ACTIVE = 4;
const MAX_WAITING = 100;

type Release = () => void;
interface Waiter {
  signal?: AbortSignal;
  resolve: (release: Release) => void;
  reject: (error: unknown) => void;
}

function createSlots() {
  let active = 0;
  const queue: Waiter[] = [];
  const release: Release = () => {
    active--;
    while (active < MAX_ACTIVE && queue.length) {
      const waiter = queue.shift()!;
      if (waiter.signal?.aborted === true) {
        waiter.reject(waiter.signal.reason);
        continue;
      }
      active++;
      waiter.resolve(release);
    }
  };
  return (signal?: AbortSignal): Release | Promise<Release> => {
    signal?.throwIfAborted();
    if (active < MAX_ACTIVE) {
      active++;
      return release;
    }
    if (queue.length >= MAX_WAITING) {
      return Promise.reject(
        new SourceFailure(
          { kind: "unknown", message: "The concurrent read budget was reached.", retryAt: null },
          true,
        ),
      );
    }
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        const index = queue.indexOf(waiter);
        if (index >= 0) {
          queue.splice(index, 1);
        }
        reject(signal?.reason);
      };
      const clean = () => signal?.removeEventListener("abort", onAbort);
      const waiter: Waiter = {
        ...(signal ? { signal } : {}),
        resolve: (value) => {
          clean();
          resolve(value);
        },
        reject: (error) => {
          clean();
          reject(error);
        },
      };
      queue.push(waiter);
      signal?.addEventListener("abort", onAbort, { once: true });
      if (signal?.aborted === true) {
        onAbort();
      }
    });
  };
}

function graphRateLimited(body: unknown): boolean {
  if (
    !(body !== null) ||
    typeof body !== "object" ||
    !("errors" in body) ||
    !Array.isArray(body.errors)
  ) {
    return false;
  }
  return body.errors.some((error: unknown) => {
    if (!(error !== null) || typeof error !== "object") {
      return false;
    }
    if ("type" in error && error.type === "RATE_LIMITED") {
      return true;
    }
    const ext = "extensions" in error ? error.extensions : null;
    return (
      ext !== null &&
      typeof ext === "object" &&
      (("type" in ext && ext.type === "RATE_LIMITED") ||
        ("code" in ext && ext.code === "RATE_LIMITED"))
    );
  });
}

/** A single source throttle for REST and GraphQL inside one host grant.
 * It does not retry, reuse credentials, or treat a permission denial as a rate limit.
 */
export function coordinateSources(options: GitHubReaderOptions): GitHubReaderOptions {
  const acquire = createSlots();
  const now = options.now ?? (() => new Date().toISOString());
  const { remember, ensureAvailable } = createCooldown(now);
  const execute = async (
    signal: AbortSignal | undefined,
    call: () => Promise<GitHubResponse>,
    graph: boolean,
  ) => {
    ensureAvailable();
    const slot = acquire(signal);
    const release = typeof slot === "function" ? slot : await slot;
    try {
      signal?.throwIfAborted();
      ensureAvailable();
      const response = await call();
      const limited =
        response.status === 429 ||
        (response.status === 403 &&
          (header(response, "x-ratelimit-remaining") === "0" ||
            header(response, "retry-after") !== undefined)) ||
        (graph && response.status === 200 && graphRateLimited(response.body));
      if (limited) {
        throw remember(response) ?? new Error("Rate limited");
      }
      if (response.status === 200 && header(response, "x-ratelimit-remaining") === "0") {
        remember(response);
      }
      signal?.throwIfAborted();
      return response;
    } finally {
      release();
    }
  };
  const graph = options.graphql ?? options.transport.graphql;
  const transport: GitHubTransport = (request) =>
    execute(request.signal, () => options.transport(request), false);
  const graphql: GitHubGraphQLTransport | undefined = graph
    ? (request) => execute(request.signal, () => graph(request), true)
    : undefined;
  return { ...options, transport, ...(graphql ? { graphql } : {}) };
}

function createCooldown(now: () => string) {
  let cooldown: ReaderError | null = null;

  const remember = (response: GitHubResponse): SourceFailure | null => {
    const at = timestamp(now());
    try {
      rejectHttp({ ...response, status: 429 }, at);
    } catch (error) {
      if (!(error instanceof SourceFailure) || error.safe.kind !== "rate_limited") {
        throw error;
      }
      const retryAt =
        hasText(error.safe.retryAt) && Date.parse(error.safe.retryAt) > Date.parse(at)
          ? error.safe.retryAt
          : new Date(Date.parse(at) + 60_000).toISOString();
      if (!hasText(cooldown?.retryAt) || Date.parse(cooldown.retryAt) < Date.parse(retryAt)) {
        cooldown = { ...error.safe, retryAt };
      }
      return new SourceFailure(cooldown);
    }
  };
  const ensureAvailable = () => {
    if (hasText(cooldown?.retryAt) && Date.parse(cooldown.retryAt) > Date.parse(timestamp(now()))) {
      throw new SourceFailure(cooldown);
    }
  };
  return { remember, ensureAvailable };
}
