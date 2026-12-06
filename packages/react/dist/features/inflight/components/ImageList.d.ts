import type { ImageBuild, LiveImage, Registry } from "../model.js";
/** The images one master commit built: tag, when, how big, and whether production runs it now. */
export declare function BuiltImages({ builds, registry }: {
    builds: ImageBuild[];
    registry: Registry;
}): import("react").JSX.Element;
/** What production runs right now, image by image, and how the board knows. */
export declare function LiveImages({ live }: {
    live: LiveImage[];
}): import("react").JSX.Element;
//# sourceMappingURL=ImageList.d.ts.map