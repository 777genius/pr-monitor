import type { SummaryPr } from "../lib/derive.js";
import type { Freshness } from "../lib/freshness.js";
import { type TimeSplit } from "../lib/time-split.js";
import type { Accuracy } from "../model.js";
/** Where the last day's PR time went, as one thin bar and its biggest share. */
export declare function TimeSplitChip({ split }: {
    split: TimeSplit;
}): import("react").JSX.Element | null;
/** How close the board's own estimates came over the last day, scored against what actually happened. */
export declare function AccuracyChip({ accuracy }: {
    accuracy: Accuracy;
}): import("react").JSX.Element;
/** "as of 04:13" while every source is current; otherwise what is behind, in the warning colour. */
export declare function FreshnessStamp({ fresh, now }: {
    fresh: Freshness;
    now: number;
}): import("react").JSX.Element;
/** A short list of PRs for a top-bar hover: number, title, and why it is listed. */
export declare function PrList({ prs }: {
    prs: SummaryPr[];
}): import("react").JSX.Element;
//# sourceMappingURL=TopBarStats.d.ts.map