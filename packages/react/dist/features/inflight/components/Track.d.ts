import type { Row } from "../lib/derive.js";
import type { Scale } from "../lib/time.js";
interface Props {
    row: Row;
    scale: Scale;
    now: number;
    history: boolean;
    onOpenRun: (pr: number, spanKey: string) => void;
}
export declare const Track: import("react").MemoExoticComponent<({ row, scale, now, history, onOpenRun }: Props) => import("react").JSX.Element>;
export {};
//# sourceMappingURL=Track.d.ts.map