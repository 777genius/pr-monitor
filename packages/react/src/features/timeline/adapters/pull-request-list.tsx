import type { PullRequestSummary, ReaderError } from "@pr-monitor/core";
import type { CSSProperties } from "react";
import { Badge, border, FailureNotice, mutedStyle, panelStyle, Timestamp } from "./presentation.js";

export interface PullRequestListProps {
  readonly items: readonly PullRequestSummary[];
  readonly selectedNumber?: number | undefined;
  readonly onSelect: (pullRequest: PullRequestSummary) => void;
  readonly loading?: boolean | undefined;
  readonly error?: ReaderError | null | undefined;
  readonly onLoadMore?: (() => void) | undefined;
}

const rowStyle: CSSProperties = {
  width: "100%",
  textAlign: "left",
  border,
  borderRadius: 7,
  padding: "11px 12px",
  color: "inherit",
  font: "inherit",
  cursor: "pointer",
};
const moreStyle: CSSProperties = {
  border,
  borderRadius: 6,
  background: "transparent",
  color: "inherit",
  padding: "7px 12px",
  marginTop: 10,
};

function PullRequestRow({
  pr,
  selected,
  onSelect,
}: {
  readonly pr: PullRequestSummary;
  readonly selected: boolean;
  readonly onSelect: PullRequestListProps["onSelect"];
}) {
  const background = selected
    ? "var(--pr-monitor-selected, rgba(104, 126, 210, 0.12))"
    : "transparent";
  const state =
    pr.state === "merged"
      ? "Merged"
      : pr.state === "closed"
        ? "Closed"
        : pr.draft
          ? "Draft"
          : "Open";
  return (
    <li>
      <button
        type="button"
        aria-current={selected ? "true" : undefined}
        aria-label={`Open pull request #${pr.number}: ${pr.title} (${state})`}
        onClick={() => {
          onSelect(pr);
        }}
        style={{ ...rowStyle, background }}
      >
        <span style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
          <span style={{ ...mutedStyle, fontFamily: "monospace" }}>#{pr.number}</span>
          <strong style={{ fontSize: 13, fontWeight: 600, overflowWrap: "anywhere", flex: 1 }}>
            {pr.title}
          </strong>
          {state !== "Open" ? <Badge>{state}</Badge> : null}
        </span>
        <span style={{ ...mutedStyle, display: "block", marginTop: 5, overflowWrap: "anywhere" }}>
          {pr.author} · {pr.headBranch} → {pr.baseBranch}
        </span>
        <span style={{ ...mutedStyle, display: "block", marginTop: 2 }}>
          Updated <Timestamp value={pr.updatedAt} />
        </span>
      </button>
    </li>
  );
}

/** A controlled list for one repository. The host owns fetching, selection and authorization. */
export function PullRequestList({
  items,
  selectedNumber,
  onSelect,
  loading = false,
  error,
  onLoadMore,
}: PullRequestListProps) {
  return (
    <section aria-label="Pull requests" aria-busy={loading} style={panelStyle}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Pull requests</h2>
        <span style={mutedStyle}>{items.length} loaded</span>
        {loading ? (
          <span role="status" style={{ ...mutedStyle, marginLeft: "auto" }}>
            Loading…
          </span>
        ) : null}
      </div>
      {error ? <FailureNotice error={error} /> : null}
      {items.length === 0 && !loading ? (
        <p style={{ ...mutedStyle, padding: "12px 0" }}>
          {error
            ? "Pull requests could not be loaded."
            : "No open pull requests in this repository."}
        </p>
      ) : null}
      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 6 }}>
        {items.map((pr) => (
          <PullRequestRow
            key={`${pr.repository.owner}/${pr.repository.repo}#${pr.number}`}
            pr={pr}
            selected={pr.number === selectedNumber}
            onSelect={onSelect}
          />
        ))}
      </ul>
      {onLoadMore ? (
        <button
          type="button"
          disabled={loading}
          onClick={onLoadMore}
          style={{ ...moreStyle, cursor: loading ? "default" : "pointer" }}
        >
          Load more pull requests
        </button>
      ) : null}
    </section>
  );
}
