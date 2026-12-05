import { Button, Dropdown, Label, Popover } from "@heroui/react";
import {
  MinusSignIcon,
  PlusSignIcon,
  SlidersHorizontalIcon,
} from "@theexperiencecompany/gaia-icons/solid-rounded";
import type { Key } from "react";
import { useBoardOverlayBoundary } from "../lib/context.js";
import { GROUP_LABEL, type GroupBy, ORDER_LABEL, type OrderBy } from "../lib/derive.js";
import type { Freshness } from "../lib/freshness.js";
import type { RefreshState } from "../model.js";
import { RefreshButton } from "./RefreshButton.js";
import { FreshnessStamp } from "./TopBarStats.js";

export interface ControlsProps {
  now: number;
  /** This browser's clock, for timing a refresh that is still running. */
  wall: number;
  refresh: RefreshState | null;
  fresh: Freshness;
  group: GroupBy;
  order: OrderBy;
  onGroup: (g: GroupBy) => void;
  onOrder: (o: OrderBy) => void;
  onZoom: (factor: number) => void;
  onNow: () => void;
  onRefresh: () => Promise<void>;
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Record<T, string>;
  onChange: (v: T) => void;
}) {
  const boundary = useBoardOverlayBoundary();
  return (
    <div className="display-row">
      <Label>{label}</Label>
      <Dropdown>
        <Button size="sm" variant="tertiary">
          {options[value]}
        </Button>
        <Dropdown.Popover {...boundary} placement="bottom end">
          <Dropdown.Menu
            aria-label={label}
            selectionMode="single"
            selectedKeys={new Set([value])}
            onAction={(key: Key) => {
              onChange(String(key) as T);
            }}
          >
            {(Object.keys(options) as T[]).map((k) => (
              <Dropdown.Item key={k} id={k} textValue={options[k]}>
                {options[k]}
                <Dropdown.ItemIndicator />
              </Dropdown.Item>
            ))}
          </Dropdown.Menu>
        </Dropdown.Popover>
      </Dropdown>
    </div>
  );
}

export function TopBarControls({
  now,
  wall,
  refresh,
  fresh,
  group,
  order,
  onGroup,
  onOrder,
  onZoom,
  onNow,
  onRefresh,
}: ControlsProps) {
  const boundary = useBoardOverlayBoundary();
  return (
    <div className="tb-controls">
      <Popover>
        <Button size="sm" variant="tertiary">
          <SlidersHorizontalIcon size={15} />
          Display
        </Button>
        <Popover.Content {...boundary} placement="bottom end" className="display-pop">
          <Popover.Dialog>
            <Choice label="Grouping" value={group} options={GROUP_LABEL} onChange={onGroup} />
            <Choice label="Ordering" value={order} options={ORDER_LABEL} onChange={onOrder} />
          </Popover.Dialog>
        </Popover.Content>
      </Popover>
      <Button
        size="sm"
        variant="tertiary"
        isIconOnly
        aria-label="Zoom out"
        onPress={() => {
          onZoom(1 / 1.4);
        }}
      >
        <MinusSignIcon size={15} />
      </Button>
      <Button
        size="sm"
        variant="tertiary"
        isIconOnly
        aria-label="Zoom in"
        onPress={() => {
          onZoom(1.4);
        }}
      >
        <PlusSignIcon size={15} />
      </Button>
      <Button size="sm" variant="tertiary" onPress={onNow}>
        Now
      </Button>
      <RefreshButton refresh={refresh} wall={wall} onRefresh={onRefresh} />
      <FreshnessStamp fresh={fresh} now={now} />
    </div>
  );
}
