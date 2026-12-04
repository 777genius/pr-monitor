import type { Row } from "../lib/derive.js";
import type { Pr, Session } from "../model.js";
/**
 * The row's state: what it means, what it is doing now, what comes next, whose move it is, and the agents that worked
 * on it. `withTitle` heads it with the PR's title, for the compact shipped rows where the title is all there is.
 */
export declare function StatusTip({ row, withTitle }: {
    row: Row;
    withTitle?: boolean;
}): import("react").JSX.Element;
/** The agent chip: which session it is, whether it is on this branch right now, and what it last said. */
export declare function AgentTip({ session, pr, now }: {
    session: Session;
    pr: Pr;
    now: number;
}): import("react").JSX.Element;
export declare function NoAgentTip({ row }: {
    row: Row;
}): import("react").JSX.Element;
export declare function AgentFixingTip(): import("react").JSX.Element;
export declare function EjectedTip({ pr }: {
    pr: Pr;
}): import("react").JSX.Element;
export declare function StackTip({ row, prs }: {
    row: Row;
    prs: Pr[];
}): import("react").JSX.Element;
export declare function ThreadsTip({ n }: {
    n: number;
}): import("react").JSX.Element;
/** For a landed PR: what the note after its bar is measuring. */
export declare function ShippedNoteTip(): import("react").JSX.Element;
//# sourceMappingURL=RowTips.d.ts.map