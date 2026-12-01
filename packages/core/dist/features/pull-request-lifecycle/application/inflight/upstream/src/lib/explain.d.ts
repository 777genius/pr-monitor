import type { Pr, Session, StageKind } from "../model.js";
import type { SectionKey, Status } from "./derive.js";
/** What a section holds and why it is on the board, for the hover on its header. */
export declare const SECTION_MEANING: Record<SectionKey, string>;
/** What a section's one-line summary is counting. */
export declare const SUMMARY_MEANING: Partial<Record<SectionKey, string>>;
export declare function statusMeaning(status: Status, pr: Pr): string;
export declare function waitingOn(status: Status, agentOn: boolean, pr?: Pr): string | null;
/** How each running stage reads in a sentence. */
export declare const STAGE_PHRASE: Record<StageKind, string>;
export declare const prStateLabel: (pr: Pr) => string;
/** Why nobody is fixing a failing PR, said so it never contradicts the agent chip beside it. */
export declare function agentAbsence(lead: Session | undefined, pr: Pr): {
    short: string;
    detail: string;
};
//# sourceMappingURL=explain.d.ts.map