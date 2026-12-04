import type { Row } from "../lib/derive.js";
import type { Snapshot } from "../model.js";
interface Props {
    row: Row;
    snap: Snapshot;
    now: number;
    onClose: () => void;
    onOpenRun: (pr: number, spanKey: string) => void;
}
export declare function DetailPanel({ row, snap, now, onClose, onOpenRun }: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=DetailPanel.d.ts.map