import { type RefObject } from "react";
import type { Deploy, Group } from "../lib/derive.js";
import { type Scale } from "../lib/time.js";
interface Props {
    groups: Group[];
    deploys: Deploy[];
    scale: Scale;
    now: number;
    selected: number | null;
    showState: boolean;
    onSelect: (pr: number) => void;
    onOpenRun: (pr: number, spanKey: string) => void;
    scrollRef: RefObject<HTMLDivElement | null>;
    /** The data is out of date; the board dims so it never passes for live. */
    stale: boolean;
}
export declare const Timeline: import("react").MemoExoticComponent<({ groups, deploys, scale, now, selected, showState, onSelect, onOpenRun, scrollRef, stale, }: Props) => import("react").JSX.Element>;
export {};
//# sourceMappingURL=Timeline.d.ts.map