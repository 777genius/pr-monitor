import { createContext, useContext } from "react";
import { useUNSAFE_PortalContext } from "react-aria/PortalProvider";
export const SnapshotContext = createContext(null);
const ExternalLinkContext = createContext(() => { });
const SessionActionsContext = createContext(null);
export const ExternalLinkProvider = ExternalLinkContext.Provider;
export const SessionActionsProvider = SessionActionsContext.Provider;
/** Position overlays within the same board that owns their existing portal. */
export function useBoardOverlayBoundary() {
    const { getContainer } = useUNSAFE_PortalContext();
    const container = getContainer?.();
    // SSR and the initial render have no DOM root. Keep the optional prop absent.
    return container ? { boundaryElement: container } : {};
}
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