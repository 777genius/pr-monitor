import { header, rejectHttp, SourceFailure } from "./errors.js";
import { InvalidResponse, timestamp } from "./validation.js";
function handleFailure(response, state, now) {
    if ([401, 403, 404].includes(response.status)) {
        state.cache.clear();
    }
    rejectHttp(response, now);
}
function remember(path, response, cache) {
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
export function createRequestClient(options, now) {
    const state = { cache: new Map() };
    return (budget, signal) => {
        let remaining = budget;
        return async (path) => {
            signal?.throwIfAborted();
            if (--remaining < 0) {
                throw new SourceFailure({ kind: "unknown", message: "The configured request budget was reached.", retryAt: null }, true);
            }
            const cached = state.cache.get(path);
            const headers = {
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
//# sourceMappingURL=request-client.js.map