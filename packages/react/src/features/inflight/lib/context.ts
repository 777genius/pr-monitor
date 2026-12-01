import { createContext, useContext } from "react";
import type { Snapshot } from "../model.js";

export const SnapshotContext = createContext<Snapshot | null>(null);
const ExternalLinkContext = createContext<(url: string) => void>(() => {});
export interface InflightSessionActions {
  canOpen: (sessionId: string) => boolean;
  open: (sessionId: string) => void;
}
const SessionActionsContext = createContext<InflightSessionActions | null>(null);

export const ExternalLinkProvider = ExternalLinkContext.Provider;
export const SessionActionsProvider = SessionActionsContext.Provider;

export function useSessionActions(): InflightSessionActions | null {
  return useContext(SessionActionsContext);
}

export function useSnapshot(): Snapshot {
  const snap = useContext(SnapshotContext);
  if (!snap) {
    throw new Error("useSnapshot needs a SnapshotContext provider");
  }
  return snap;
}

export function usePrUrl(): (number: number) => string {
  const { repo } = useSnapshot();
  return (number) => `https://github.com/${repo}/pull/${number}`;
}

export function useOpenUrl(): (url: string) => void {
  return useContext(ExternalLinkContext);
}
