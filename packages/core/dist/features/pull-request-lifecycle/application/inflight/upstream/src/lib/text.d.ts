/** Splits text on a capturing pattern, keeping each piece's offset so it can key a React list. */
export declare function tokens(text: string, pattern: RegExp): Array<{
    part: string;
    at: number;
}>;
/** True only for a supplied, nonempty text value; whitespace is retained. */
export declare function hasText(value: string | null | undefined): value is string;
//# sourceMappingURL=text.d.ts.map