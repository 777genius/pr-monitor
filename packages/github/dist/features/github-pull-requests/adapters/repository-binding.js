import { SourceFailure } from "./errors.js";
/** Compare identity carried by this response; a separate name lookup is not its provenance. */
export function assertRepositoryIdentity(actual, expected) {
    if (expected !== undefined &&
        (typeof expected !== "string" ||
            expected.length === 0 ||
            expected.length > 512 ||
            actual !== expected)) {
        throw new SourceFailure({
            kind: "invalid_request",
            message: "The GitHub repository identity changed. Reconnect Pull Requests.",
            retryAt: null,
        });
    }
}
//# sourceMappingURL=repository-binding.js.map