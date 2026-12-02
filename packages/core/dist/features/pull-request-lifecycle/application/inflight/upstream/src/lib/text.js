/** Splits text on a capturing pattern, keeping each piece's offset so it can key a React list. */
export function tokens(text, pattern) {
    let at = 0;
    return text.split(pattern).map((part) => {
        const piece = { part, at };
        at += part.length;
        return piece;
    });
}
/** True only for a supplied, nonempty text value; whitespace is retained. */
export function hasText(value) {
    return typeof value === "string" && value.length > 0;
}
//# sourceMappingURL=text.js.map