import type { Conclusion, ExecutionStatus, PullRequestSnapshot, ReaderError } from "@pr-monitor/core";
import type { CSSProperties, ReactNode } from "react";
export interface SnapshotDisplayProps {
    readonly snapshot: PullRequestSnapshot;
    readonly now: string;
    readonly historical: boolean;
    readonly onOpenUrl?: ((url: string) => void) | undefined;
}
export declare const panelStyle: CSSProperties;
export declare const mutedStyle: CSSProperties;
export declare const border = "1px solid var(--color-border, rgba(127, 127, 127, 0.24))";
export declare const cellStyle: CSSProperties;
type Tone = "neutral" | "positive" | "warning" | "negative";
export declare function Badge({ children, tone, }: {
    readonly children: ReactNode;
    readonly tone?: Tone;
}): import("react").JSX.Element;
export declare function readableStatus(value: string): string;
export declare function ExecutionBadge({ status, conclusion, historical, }: {
    readonly status: ExecutionStatus;
    readonly conclusion: Conclusion | null;
    readonly historical?: boolean;
}): import("react").JSX.Element;
export declare function GitHubLink({ url, children, onOpenUrl, }: {
    readonly url: string | null;
    readonly children: ReactNode;
    readonly onOpenUrl?: ((url: string) => void) | undefined;
}): import("react").JSX.Element;
export declare function Timestamp({ value }: {
    readonly value: string | null;
}): import("react").JSX.Element;
export declare function FailureNotice({ error }: {
    readonly error: ReaderError;
}): import("react").JSX.Element;
export {};
//# sourceMappingURL=presentation.d.ts.map