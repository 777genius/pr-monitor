import type { Summary } from "../lib/derive.js";
import type { TimeSplit } from "../lib/time-split.js";
import type { Accuracy, Registry } from "../model.js";
import { TopBarControls, type ControlsProps } from "./TopBarControls.js";
import { TimeSplitChip } from "./TopBarStats.js";
import { TopBarLanded, TopBarNeeds, TopBarNext } from "./TopBarSummary.js";

interface Props extends ControlsProps {
  summary: Summary;
  registry: Registry;
  split: TimeSplit;
  accuracy: Accuracy;
  onJump: (pr: number) => void;
}

export function TopBar({ summary, registry, split, accuracy, onJump, ...controls }: Props) {
  return (
    <header className="topbar">
      <TopBarNeeds summary={summary} />
      <TopBarNext summary={summary} accuracy={accuracy} now={controls.now} onJump={onJump} />
      <TopBarLanded summary={summary} registry={registry} />
      <TimeSplitChip split={split} />
      <TopBarControls {...controls} />
    </header>
  );
}
