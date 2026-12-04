import { type LifecycleView, type PullRequestSnapshot, type ReaderError } from "@pr-monitor/core";
export declare function SnapshotHeader({ snapshot, view, historical, refreshing, onOpenUrl, }: {
    readonly snapshot: PullRequestSnapshot;
    readonly view: LifecycleView;
    readonly historical: boolean;
    readonly refreshing: boolean;
    readonly onOpenUrl?: ((url: string) => void) | undefined;
}): import("react").JSX.Element;
export declare function SnapshotNotices({ snapshot, historical, error, }: {
    readonly snapshot: PullRequestSnapshot;
    readonly historical: boolean;
    readonly error?: ReaderError | null | undefined;
}): import("react").JSX.Element;
export declare function ObservationLanes({ view, historical, }: {
    readonly view: LifecycleView;
    readonly historical: boolean;
}): import("react").JSX.Element;
//# sourceMappingURL=timeline-summary.d.ts.map