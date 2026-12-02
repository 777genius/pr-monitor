import { type PixelBloom, type PixelColor } from "./pixel.js";
export type GradientDirection = "up" | "down" | "left" | "right";
export type DitherGradientProps = {
    /** The colour the gradient starts solid as — a palette name, a hue, or "currentColor" to take the element's own CSS
     * colour (local change: inflight's stage colours live in CSS variables, not the kit's palette). */
    from: PixelColor | "currentColor";
    /** What it dissolves into: another colour for a two-tone dither blend, or
     * "transparent" (default) so the background shows through. */
    to?: PixelColor | "transparent";
    /** Where `to` ends up — "up" reads as a glow rising from the bottom edge. */
    direction?: GradientDirection;
    /** CSS px per dither cell — bigger is chunkier. */
    cell?: number;
    /** Overall opacity multiplier. */
    opacity?: number;
    /** Glow on the dither fill. */
    bloom?: PixelBloom;
    /** Local change: every lit cell at full colour, the density alone making the fade, so the ramp reads as the same
     * colour as a solid it continues. Off keeps the kit's soft falloff. */
    crisp?: boolean;
    className?: string;
};
export declare function DitherGradient({ from, to, direction, cell, opacity, bloom, crisp, className, }: DitherGradientProps): import("react").JSX.Element;
//# sourceMappingURL=gradient.d.ts.map