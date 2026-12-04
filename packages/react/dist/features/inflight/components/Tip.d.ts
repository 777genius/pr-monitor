import type { ReactNode } from "react";
import type { KeyMark } from "../lib/key.js";
interface TipProps {
    mark?: KeyMark | undefined;
    title: ReactNode;
    /** One plain sentence on what this means, before any numbers. */
    lead?: ReactNode;
    state?: string | undefined;
    tone?: string | undefined;
    facts?: Array<[string, ReactNode]> | undefined;
    list?: ReactNode[] | undefined;
    listTitle?: string | undefined;
    /** Further titled blocks after the list, for a tip that has more than one kind of thing to list. */
    sections?: Array<{
        title: string;
        body: ReactNode;
    }> | undefined;
    hint?: string | undefined;
    /** A tip that is mostly a table (images, jobs, PR lists) gets more room; prose wraps at the normal width. */
    wide?: boolean;
}
/** Every tooltip has the same skeleton: a title with its state, label/value facts, one list, and what a click does. */
export declare function Tip({ title, state, tone, lead, facts, list, listTitle, sections, hint, mark, wide, }: TipProps): import("react").JSX.Element;
export declare function TextTip({ text }: {
    text: string;
}): import("react").JSX.Element;
export {};
//# sourceMappingURL=Tip.d.ts.map