import type {
  Conclusion,
  ExecutionStatus,
  PullRequestSnapshot,
  ReaderError,
} from "@pr-monitor/core";
import type { CSSProperties, ReactNode } from "react";

export interface SnapshotDisplayProps {
  readonly snapshot: PullRequestSnapshot;
  readonly now: string;
  readonly historical: boolean;
  readonly onOpenUrl?: ((url: string) => void) | undefined;
}

export const panelStyle: CSSProperties = {
  color: "var(--color-text, inherit)",
  fontFamily: "inherit",
  fontSize: 13,
  lineHeight: 1.5,
};

export const mutedStyle: CSSProperties = { opacity: 0.72, fontSize: 12 };
export const border = "1px solid var(--color-border, rgba(127, 127, 127, 0.24))";
export const cellStyle: CSSProperties = {
  textAlign: "left",
  padding: "9px 12px",
  borderBottom: border,
  verticalAlign: "top",
};

type Tone = "neutral" | "positive" | "warning" | "negative";
const toneColors: Record<Tone, string> = {
  neutral: "var(--color-text, inherit)",
  positive: "var(--pr-monitor-positive, #16834b)",
  warning: "var(--pr-monitor-warning, #b97605)",
  negative: "var(--pr-monitor-negative, #d34848)",
};

export function Badge({
  children,
  tone = "neutral",
}: {
  readonly children: ReactNode;
  readonly tone?: Tone;
}) {
  return (
    <span
      style={{
        display: "inline-block",
        padding: "2px 7px",
        border,
        borderRadius: 5,
        color: toneColors[tone],
        fontSize: 11,
        fontWeight: 600,
        boxSizing: "border-box",
        maxWidth: "100%",
        overflowWrap: "anywhere",
        whiteSpace: "normal",
      }}
    >
      {children}
    </span>
  );
}

export function readableStatus(value: string): string {
  return value.replaceAll("_", " ").replace(/^./, (character) => character.toUpperCase());
}

export function ExecutionBadge({
  status,
  conclusion,
  historical = false,
}: {
  readonly status: ExecutionStatus;
  readonly conclusion: Conclusion | null;
  readonly historical?: boolean;
}) {
  const label =
    status === "completed" ? readableStatus(conclusion ?? "unknown") : readableStatus(status);
  const tone: Tone = historical
    ? "neutral"
    : status !== "completed"
      ? "neutral"
      : conclusion === "success"
        ? "positive"
        : conclusion === "failure" || conclusion === "timed_out" || conclusion === "startup_failure"
          ? "negative"
          : "warning";
  return <Badge tone={tone}>{label}</Badge>;
}

function safeGitHubUrl(value: string | null): string | null {
  if (value === null) {
    return null;
  }
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      url.hostname === "github.com" &&
      url.port === "" &&
      url.username === "" &&
      url.password === ""
      ? url.href
      : null;
  } catch {
    return null;
  }
}

export function GitHubLink({
  url,
  children,
  onOpenUrl,
}: {
  readonly url: string | null;
  readonly children: ReactNode;
  readonly onOpenUrl?: ((url: string) => void) | undefined;
}) {
  const href = safeGitHubUrl(url);
  if (href === null) {
    return <span>{children}</span>;
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      style={{ color: "inherit", textUnderlineOffset: 3 }}
      onClick={
        onOpenUrl
          ? (event) => {
              event.preventDefault();
              onOpenUrl(href);
            }
          : undefined
      }
    >
      {children}
    </a>
  );
}

export function Timestamp({ value }: { readonly value: string | null }) {
  const timestamp = value === null ? Number.NaN : Date.parse(value);
  if (!Number.isFinite(timestamp)) {
    return <span>Unknown</span>;
  }
  const iso = new Date(timestamp).toISOString();
  return <time dateTime={iso}>{iso.slice(0, 19).replace("T", " ")} UTC</time>;
}

export function FailureNotice({ error }: { readonly error: ReaderError }) {
  return (
    <div role="alert" style={{ padding: "10px 12px", border, borderRadius: 6, margin: "8px 0" }}>
      <strong>{readableStatus(error.kind)}.</strong> {error.message}
      {error.retryAt !== null ? (
        <div style={mutedStyle}>
          Next permitted attempt: <Timestamp value={error.retryAt} />
        </div>
      ) : null}
    </div>
  );
}
