import { type Row } from "../lib/derive.js";
interface Props {
    row: Row;
    history: boolean;
    /** Grouped by agent, the section no longer says the state, so the row has to. */
    showState: boolean;
    stackAbove: boolean;
    stackBelow: boolean;
}
export declare function RowLabel({ row, history, showState, stackAbove, stackBelow }: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=RowLabel.d.ts.map