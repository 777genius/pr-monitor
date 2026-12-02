import type { Snapshot } from "../model.js";
export declare const SnapshotContext: import("react").Context<Snapshot | null>;
export interface InflightSessionActions {
    canOpen: (sessionId: string) => boolean;
    open: (sessionId: string) => void;
}
export declare const ExternalLinkProvider: import("react").Provider<(url: string) => void>;
export declare const SessionActionsProvider: import("react").Provider<InflightSessionActions | null>;
export declare function useSessionActions(): InflightSessionActions | null;
export declare function useSnapshot(): Snapshot;
export declare function usePrUrl(): (number: number) => string;
export declare function useOpenUrl(): (url: string) => void;
//# sourceMappingURL=context.d.ts.map