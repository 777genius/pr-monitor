export declare class InvalidResponse extends Error {
    constructor();
}
export declare function record(value: unknown): Record<string, unknown>;
export declare function array(value: unknown): readonly unknown[];
export declare function string(value: unknown, max?: number): string;
export declare function integer(value: unknown): number;
export declare function boolean(value: unknown): boolean;
export declare function timestamp(value: unknown): string;
export declare function optionalTimestamp(value: unknown): string | null;
export declare function sha(value: unknown): string;
export declare function safeUrl(value: unknown): string | null;
export declare function hasText(value: string | null | undefined): value is string;
export declare function hasNonzeroNumber(value: number | null | undefined): value is number;
//# sourceMappingURL=validation.d.ts.map