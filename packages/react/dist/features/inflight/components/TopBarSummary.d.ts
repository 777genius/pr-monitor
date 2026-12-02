import type { Summary } from "../lib/derive.js";
import type { Accuracy, Registry } from "../model.js";
export declare function TopBarNeeds({ summary }: {
    summary: Summary;
}): import("react").JSX.Element;
export declare function TopBarNext({ summary, accuracy, now, onJump, }: {
    summary: Summary;
    accuracy: Accuracy;
    now: number;
    onJump: (pr: number) => void;
}): import("react").JSX.Element;
export declare function TopBarLanded({ summary, registry }: {
    summary: Summary;
    registry: Registry;
}): import("react").JSX.Element;
//# sourceMappingURL=TopBarSummary.d.ts.map