import type { MarkerKind, Outcome, StageKind } from "../model.js";
export type KeyMark = {
    kind: "stage";
    stage: StageKind;
    outcome: Outcome;
} | {
    kind: "projection";
    stage: StageKind;
    overdue: boolean;
} | {
    kind: "marker";
    marker: MarkerKind;
    ok: boolean;
} | {
    kind: "activity";
} | {
    kind: "local";
    failed: boolean;
} | {
    kind: "deploy";
};
/** What a mark on the timeline means, in one sentence. */
export declare function meaning(mark: KeyMark): string;
//# sourceMappingURL=key.d.ts.map