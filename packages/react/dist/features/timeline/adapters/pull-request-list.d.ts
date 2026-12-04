import type { PullRequestSummary, ReaderError } from "@pr-monitor/core";
export interface PullRequestListProps {
    readonly items: readonly PullRequestSummary[];
    readonly selectedNumber?: number | undefined;
    readonly onSelect: (pullRequest: PullRequestSummary) => void;
    readonly loading?: boolean | undefined;
    readonly error?: ReaderError | null | undefined;
    readonly onLoadMore?: (() => void) | undefined;
}
/** A controlled list for one repository. The host owns fetching, selection and authorization. */
export declare function PullRequestList({ items, selectedNumber, onSelect, loading, error, onLoadMore, }: PullRequestListProps): import("react").JSX.Element;
//# sourceMappingURL=pull-request-list.d.ts.map