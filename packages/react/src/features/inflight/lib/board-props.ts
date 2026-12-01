import type { RefreshState, Snapshot } from "../model.js";
import type { InflightSessionActions } from "./context.js";

export interface InflightBoardProps {
  snapshot: Snapshot;
  refresh: RefreshState | null;
  loadError?: string | null;
  onRefresh: () => Promise<void>;
  projectKey: string;
  isActive?: boolean;
  onOpenUrl: (url: string) => void;
  sessionActions?: InflightSessionActions;
  /** Optional host clock for deterministic replay; live boards use wall time. */
  clock?: number;
}
