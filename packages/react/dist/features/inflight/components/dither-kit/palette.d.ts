export type Rgb = [number, number, number];
export type DitherColor = "green" | "blue" | "purple" | "pink" | "orange" | "red" | "grey";
export type Seed = {
    fill: Rgb;
    line: Rgb;
    star: Rgb;
};
export declare const PALETTE: Record<DitherColor, Seed>;
export declare const rgb: ([r, g, b]: Rgb, k?: number, a?: number) => string;
export declare const seedOfColor: (color: DitherColor) => Seed;
export declare const isDitherColor: (value: unknown) => value is DitherColor;
//# sourceMappingURL=palette.d.ts.map