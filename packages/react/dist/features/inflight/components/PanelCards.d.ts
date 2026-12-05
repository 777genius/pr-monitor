import type { Session } from "../model.js";
/** Who is on this PR, what it last said, and what it costs to keep it there. */
export declare function AgentCard({ session, branch, now, showObservedTokens, }: {
    session: Session;
    branch: string;
    now: number;
    showObservedTokens: boolean;
}): import("react").JSX.Element;
export { LocalCard } from "./LocalCard.js";
//# sourceMappingURL=PanelCards.d.ts.map