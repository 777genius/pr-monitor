import type { Marker, Pr } from "../model.js";
/** Marks an agent leaves on this Mac: what each one was, in plain words. */
export declare const LOCAL_MARK_LEAD: Partial<Record<Marker["kind"], string>>;
export declare function MarkerTip({ marker, pr }: {
    marker: Marker;
    pr?: Pr;
}): import("react").JSX.Element;
//# sourceMappingURL=MarkerTip.d.ts.map