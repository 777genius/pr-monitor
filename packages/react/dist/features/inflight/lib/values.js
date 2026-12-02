/** Preserve upstream truthiness while explicitly narrowing optional source fields. */
export function hasText(value) {
    return value !== null && value !== undefined && value.length > 0;
}
export function hasNonZeroNumber(value) {
    return value !== null && value !== undefined && value !== 0 && !Number.isNaN(value);
}
//# sourceMappingURL=values.js.map