export class InvalidResponse extends Error {
    constructor() {
        super("GitHub returned an invalid response.");
    }
}
export function record(value) {
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
        throw new InvalidResponse();
    }
    return value;
}
export function array(value) {
    if (!Array.isArray(value) || value.length > 1000) {
        throw new InvalidResponse();
    }
    return value;
}
export function string(value, max = 4096) {
    if (typeof value !== "string" || value.length === 0 || value.length > max) {
        throw new InvalidResponse();
    }
    return value;
}
export function integer(value) {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
        throw new InvalidResponse();
    }
    return value;
}
export function boolean(value) {
    if (typeof value !== "boolean") {
        throw new InvalidResponse();
    }
    return value;
}
export function timestamp(value) {
    const result = string(value, 40);
    if (!/^\d{4}-\d\d-\d\dT/.test(result) || !Number.isFinite(Date.parse(result))) {
        throw new InvalidResponse();
    }
    const year = Number(result.slice(0, 4));
    const month = Number(result.slice(5, 7));
    const day = Number(result.slice(8, 10));
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
    if (days === undefined || day < 1 || day > days) {
        throw new InvalidResponse();
    }
    return result;
}
export function optionalTimestamp(value) {
    return value === null || value === undefined ? null : timestamp(value);
}
export function sha(value) {
    const result = string(value, 64);
    if (!/^[a-f\d]{40,64}$/i.test(result)) {
        throw new InvalidResponse();
    }
    return result.toLowerCase();
}
export function safeUrl(value) {
    if (typeof value !== "string" || value.length > 2048) {
        return null;
    }
    try {
        const url = new URL(value);
        return url.protocol === "https:" &&
            url.hostname === "github.com" &&
            !url.username &&
            !url.password &&
            !url.port
            ? url.href
            : null;
    }
    catch {
        return null;
    }
}
export function hasText(value) {
    return typeof value === "string" && value.length > 0;
}
export function hasNonzeroNumber(value) {
    return typeof value === "number" && value !== 0 && !Number.isNaN(value);
}
//# sourceMappingURL=validation.js.map