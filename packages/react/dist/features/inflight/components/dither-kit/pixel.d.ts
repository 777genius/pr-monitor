import { type DitherColor, type Rgb } from "./palette.js";
export declare const BAYER4: number[][];
export declare const clamp01: (t: number) => number;
/** 32-bit FNV-1a hash — turns any string seed into a stable uint32. */
export declare function fnv1a(str: string): number;
/** Tiny deterministic PRNG (xorshift32) — returns floats in [0, 1). */
export declare function xorshift32(seed: number): () => number;
/** A named palette colour or a raw hue (0–360). */
export type PixelColor = DitherColor | number;
/** Hue (0–360) → an rgb fill tuned to sit alongside the chart palette. */
export declare function hueFill(hue: number): Rgb;
/** Resolve a {@link PixelColor} to its rgb fill. */
export declare function fillOf(color: PixelColor): Rgb;
export type PixelBloom = "off" | "low" | "high" | "aura";
export type PixelBloomStyle = {
    filter: string;
    opacity: number;
    mixBlendMode: "plus-lighter";
    imageRendering: "auto";
};
/** Style for the bloom layer canvas. null when off. */
export declare function pixelBloomStyle(bloom: PixelBloom): PixelBloomStyle | null;
/** Whether the OS asks for reduced motion (skip entrances). */
export declare function pixelPrefersReducedMotion(): boolean;
//# sourceMappingURL=pixel.d.ts.map