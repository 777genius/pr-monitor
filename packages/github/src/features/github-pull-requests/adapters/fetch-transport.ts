import type { GitHubTransport } from "./transport.js";
import { InvalidResponse } from "./validation.js";
import { isGitHubReadPath } from "./request-path.js";

export interface FetchTransportOptions {
  /** Called inside the trusted host. Credentials are never stored by PR Monitor. */
  readonly getToken?: () => Promise<string>;
  readonly fetch?: typeof globalThis.fetch;
}

async function readBoundedJson(response: Response): Promise<unknown> {
  if (!response.body) {
    throw new InvalidResponse();
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let body = "";
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) {
        break;
      }
      size += chunk.value.byteLength;
      if (size > 4 * 1024 * 1024) {
        await reader.cancel();
        throw new InvalidResponse();
      }
      body += decoder.decode(chunk.value, { stream: true });
    }
    body += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    throw new InvalidResponse();
  }
  return parsed;
}

/** Official api.github.com only; redirect and response-size limits keep this out of generic proxy territory. */
export function createFetchTransport(options: FetchTransportOptions = {}): GitHubTransport {
  const fetcher = options.fetch ?? globalThis.fetch;
  return async (request) => {
    if (!isGitHubReadPath(request.path)) {
      throw new Error("Invalid GitHub API path.");
    }
    const token = await options.getToken?.();
    const response = await fetcher(`https://api.github.com${request.path}`, {
      method: "GET",
      redirect: "error",
      headers: {
        ...request.headers,
        ...(token !== undefined && token.length > 0 ? { authorization: `Bearer ${token}` } : {}),
      },
      signal: request.signal
        ? AbortSignal.any([request.signal, AbortSignal.timeout(20_000)])
        : AbortSignal.timeout(20_000),
    });
    const headers: Record<string, string> = {};
    for (const name of [
      "etag",
      "link",
      "x-ratelimit-remaining",
      "x-ratelimit-reset",
      "retry-after",
    ]) {
      const value = response.headers.get(name);
      if (value !== null) {
        headers[name] = value;
      }
    }
    if (response.status !== 200) {
      await response.body?.cancel();
      return { status: response.status, headers, body: null };
    }
    return { status: response.status, headers, body: await readBoundedJson(response) };
  };
}
