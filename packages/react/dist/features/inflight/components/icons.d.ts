import type { StatusKind } from "../lib/derive.js";
import type { Pr, Tool } from "../model.js";
export declare function StatusIcon({ kind, size }: {
    kind: StatusKind;
    size?: number;
}): import("react").JSX.Element;
/** GitHub's own vocabulary: the icon says open, draft, merged or closed before any text does. */
export declare function PrStateIcon({ pr, size }: {
    pr: Pr;
    size?: number;
}): import("react").JSX.Element;
export declare function ToolIcon({ tool, size }: {
    tool: Tool;
    size?: number;
}): import("react").JSX.Element;
//# sourceMappingURL=icons.d.ts.map