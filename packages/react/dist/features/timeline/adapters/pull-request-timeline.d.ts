import { type PullRequestSnapshot, type ReaderError } from "@pr-monitor/core";
export interface PullRequestTimelineProps {
    readonly snapshot: PullRequestSnapshot;
    readonly now: string;
    readonly refreshing?: boolean | undefined;
    readonly error?: ReaderError | null | undefined;
    readonly onOpenUrl?: ((url: string) => void) | undefined;
}
/** Read-only presentation: the host supplies a snapshot and the clock, and owns every IO action. */
export declare function PullRequestTimeline({ snapshot, now, refreshing, error, onOpenUrl, }: PullRequestTimelineProps): import("react").JSX.Element;
//# sourceMappingURL=pull-request-timeline.d.ts.map