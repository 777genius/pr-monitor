import { createContext, useContext } from "react";
import type { Snapshot } from "../model.js";

export const SnapshotContext = createContext<Snapshot | null>(null);
const ExternalLinkContext = createContext<(url: string) => void>(() => undefined);

export const ExternalLinkProvider = ExternalLinkContext.Provider;

export function useSnapshot(): Snapshot {
  const snap = useContext(SnapshotContext);
  if (!snap) throw new Error("useSnapshot needs a SnapshotContext provider");
  return snap;
}

export function usePrUrl(): (number: number) => string {
  const { repo } = useSnapshot();
  return (number) => `https://github.com/${repo}/pull/${number}`;
}

export function useOpenUrl(): (url: string) => void {
  return useContext(ExternalLinkContext);
}
