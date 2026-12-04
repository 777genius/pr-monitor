export function limit(value, fallback, maximum) {
    if (value === undefined) {
        return fallback;
    }
    if (!Number.isSafeInteger(value) || value < 1 || value > maximum) {
        throw new RangeError(`Limit must be between 1 and ${maximum}.`);
    }
    return value;
}
export function invalidRequest() {
    return {
        ok: false,
        error: {
            kind: "invalid_request",
            message: "A valid GitHub repository and pull request number are required.",
            retryAt: null,
        },
    };
}
//# sourceMappingURL=reader-context.js.map