import { GRAPHQL_DOCUMENTS } from "./graphql-documents.js";
import { InvalidResponse } from "./validation.js";
import { isGitHubReadPath } from "./request-path.js";
function decode(decoder, chunk) {
    try {
        return chunk === undefined ? decoder.decode() : decoder.decode(chunk, { stream: true });
    }
    catch {
        throw new InvalidResponse();
    }
}
async function readBoundedJson(response) {
    if (!response.body) {
        throw new InvalidResponse();
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let body = "";
    let size = 0;
    let ended = false;
    try {
        for (;;) {
            const chunk = await reader.read();
            if (chunk.done) {
                ended = true;
                break;
            }
            size += chunk.value.byteLength;
            if (size > 4 * 1024 * 1024) {
                throw new InvalidResponse();
            }
            body += decode(decoder, chunk.value);
        }
        body += decode(decoder);
    }
    finally {
        if (!ended) {
            await reader.cancel().catch(() => {
                // Cleanup cannot replace the original decoding, size or network failure.
            });
        }
        reader.releaseLock();
    }
    let parsed;
    try {
        parsed = JSON.parse(body);
    }
    catch {
        throw new InvalidResponse();
    }
    return parsed;
}
/** Fixed-operation GraphQL reads use the same ephemeral host credential as REST. */
export function createFetchGraphQLTransport(options = {}) {
    const fetcher = options.fetch ?? globalThis.fetch;
    return async (request) => {
        const query = GRAPHQL_DOCUMENTS[request.operation];
        if (!query) {
            throw new InvalidResponse();
        }
        const token = await options.getToken?.(request.signal);
        const response = await fetcher("https://api.github.com/graphql", {
            method: "POST",
            redirect: "error",
            headers: {
                accept: "application/vnd.github+json",
                "content-type": "application/json",
                "x-github-api-version": "2026-03-10",
                ...(token !== undefined && token.length > 0 ? { authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ query, variables: request.variables }),
            signal: request.signal
                ? AbortSignal.any([request.signal, AbortSignal.timeout(20_000)])
                : AbortSignal.timeout(20_000),
        });
        const headers = {};
        for (const name of ["retry-after", "x-ratelimit-remaining", "x-ratelimit-reset"]) {
            const value = response.headers.get(name);
            if (value !== null) {
                headers[name] = value;
            }
        }
        if (response.status !== 200) {
            await response.body?.cancel().catch(() => { });
            return { status: response.status, headers, body: null };
        }
        return { status: response.status, headers, body: await readBoundedJson(response) };
    };
}
/** Official api.github.com only; redirect and response-size limits keep this out of generic proxy territory. */
export function createFetchTransport(options = {}) {
    const fetcher = options.fetch ?? globalThis.fetch;
    const transport = async (request) => {
        if (!isGitHubReadPath(request.path)) {
            throw new Error("Invalid GitHub API path.");
        }
        const token = await options.getToken?.(request.signal);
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
        const headers = {};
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
            await response.body?.cancel().catch(() => {
                // The observed HTTP status still governs authorization and cooldown.
            });
            return { status: response.status, headers, body: null };
        }
        return { status: response.status, headers, body: await readBoundedJson(response) };
    };
    return Object.assign(transport, { graphql: createFetchGraphQLTransport(options) });
}
//# sourceMappingURL=fetch-transport.js.map