import type { Summary } from "../lib/derive.js";
import type { TimeSplit } from "../lib/time-split.js";
import type { Accuracy, Registry } from "../model.js";
import { type ControlsProps } from "./TopBarControls.js";
interface Props extends ControlsProps {
    summary: Summary;
    registry: Registry;
    split: TimeSplit;
    accuracy: Accuracy;
    onJump: (pr: number) => void;
}
export declare function TopBar({ summary, registry, split, accuracy, onJump, ...controls }: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=TopBar.d.ts.map