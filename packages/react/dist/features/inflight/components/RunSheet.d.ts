import type { Pr, Snapshot, Span } from "../model.js";
interface Props {
    pr: Pr;
    span: Span;
    snap: Snapshot;
    now: number;
    onClose: () => void;
}
export declare function RunSheet({ pr, span, snap, now, onClose }: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=RunSheet.d.ts.map