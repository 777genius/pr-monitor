import { createContext, useContext } from "react";
export const SnapshotContext = createContext(null);
const ExternalLinkContext = createContext(() => { });
const SessionActionsContext = createContext(null);
export const ExternalLinkProvider = ExternalLinkContext.Provider;
export const SessionActionsProvider = SessionActionsContext.Provider;
export function useSessionActions() {
    return useContext(SessionActionsContext);
}
export function useSnapshot() {
    const snap = useContext(SnapshotContext);
    if (!snap) {
        throw new Error("useSnapshot needs a SnapshotContext provider");
    }
    return snap;
}
export function usePrUrl() {
    const { repo } = useSnapshot();
    return (number) => `https://github.com/${repo}/pull/${number}`;
}
export function useOpenUrl() {
    return useContext(ExternalLinkContext);
}
//# sourceMappingURL=context.js.map