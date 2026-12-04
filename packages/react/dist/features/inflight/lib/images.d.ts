import type { ImageBuild, Registry } from "../model.js";
export type ImageState = "live" | "waiting" | "replaced" | "registry-latest" | "registry-other" | "not-current" | "unknown";
export declare const IMAGE_STATE_LABEL: Record<ImageState, string>;
/**
 * Where a built image stands: what production runs now, built after what it runs (so it has not gone out yet, or its
 * deploy failed), or since replaced by a newer build.
 */
export declare function imageState(build: ImageBuild, registry: Registry): ImageState;
/** "1.9 GB", "742 MB": an image's size at a glance. */
export declare function formatBytes(bytes: number): string;
//# sourceMappingURL=images.d.ts.map