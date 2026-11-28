import {
  formatDuration,
  type LifecycleView,
  type PullRequestSnapshot,
  type ReaderError,
} from "@pr-monitor/core";
import {
  Badge,
  border,
  FailureNotice,
  GitHubLink,
  mutedStyle,
  readableStatus,
  Timestamp,
} from "./presentation.js";

const ciLabels: Record<LifecycleView["ci"], string> = {
  unknown: "Not fully known",
  queued: "Queued",
  running: "Running",
  failed: "Failed",
  attention: "Needs attention",
  passed: "Passed",
};
const reviewLabels: Record<LifecycleView["review"], string> = {
  unknown: "Not fully known",
  pending: "Awaiting approval on this head",
  changes_requested: "Changes requested",
  approved: "Approval on this head",
};
const mergeLabels: Record<LifecycleView["merge"], string> = {
  merged: "Merged",
  closed: "Closed",
  draft: "Draft",
  conflicts: "Conflicts reported",
  blocked: "Blocked",
  unknown: "Eligibility not established",
};

export function SnapshotHeader({
  snapshot,
  view,
  historical,
  refreshing,
  onOpenUrl,
}: {
  readonly snapshot: PullRequestSnapshot;
  readonly view: LifecycleView;
  readonly historical: boolean;
  readonly refreshing: boolean;
  readonly onOpenUrl?: ((url: string) => void) | undefined;
}) {
  const pr = snapshot.pullRequest;
  return (
    <header>
      <div style={{ ...mutedStyle, marginBottom: 4 }}>
        {pr.repository.owner}/{pr.repository.repo} · #{pr.number}
      </div>
      <h2 style={{ margin: "0 0 8px", fontSize: 18, lineHeight: 1.35, overflowWrap: "anywhere" }}>
        <GitHubLink url={pr.url} onOpenUrl={onOpenUrl}>
          {pr.title}
        </GitHubLink>
      </h2>
      <div style={{ display: "flex", gap: "4px 12px", flexWrap: "wrap", ...mutedStyle }}>
        <span>{pr.author}</span>
        <span>PR age {formatDuration(view.ageMs)}</span>
        <code aria-label={`Head commit ${pr.headSha}`}>Head {pr.headSha.slice(0, 12)}</code>
        <span style={{ overflowWrap: "anywhere" }}>
          {pr.headBranch} → {pr.baseBranch}
        </span>
      </div>
      <div style={{ ...mutedStyle, marginTop: 8 }}>
        {historical ? "Last successful snapshot: " : "Updated: "}
        <Timestamp value={snapshot.fetchedAt} />
        {refreshing ? <span role="status"> · Refreshing…</span> : null}
      </div>
    </header>
  );
}

export function SnapshotNotices({
  snapshot,
  historical,
  error,
}: {
  readonly snapshot: PullRequestSnapshot;
  readonly historical: boolean;
  readonly error?: ReaderError | null | undefined;
}) {
  return (
    <>
      {error ? <FailureNotice error={error} /> : null}
      {historical ? (
        <p role="status" style={{ padding: "9px 12px", border, borderRadius: 6 }}>
          Showing a saved snapshot. Status and execution timing may be out of date.
        </p>
      ) : null}
      {snapshot.issues.length > 0 ? (
        <aside
          aria-label="Incomplete data"
          style={{ border, borderRadius: 6, padding: "8px 12px", marginTop: 10 }}
        >
          <strong style={{ fontSize: 12 }}>Some observations are incomplete</strong>
          <ul style={{ margin: "4px 0 0", paddingLeft: 18, ...mutedStyle }}>
            {snapshot.issues.map((issue, index) => (
              <li key={`${issue.section}:${issue.code}:${index}`}>
                {readableStatus(issue.section)}: {issue.message}
                {issue.retryAt !== null ? (
                  <>
                    {" "}
                    Retry after <Timestamp value={issue.retryAt} />.
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        </aside>
      ) : null}
    </>
  );
}

export function ObservationLanes({
  view,
  historical,
}: {
  readonly view: LifecycleView;
  readonly historical: boolean;
}) {
  const ciTone = historical
    ? "neutral"
    : view.ci === "passed"
      ? "positive"
      : view.ci === "failed"
        ? "negative"
        : view.ci === "attention"
          ? "warning"
          : "neutral";
  return (
    <>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
          gap: 8,
          marginTop: 14,
        }}
      >
        <section aria-label="CI lane" style={{ border, borderRadius: 7, padding: "10px 12px" }}>
          <h3 style={{ ...mutedStyle, margin: "0 0 7px" }}>CI</h3>
          <Badge tone={ciTone}>{ciLabels[view.ci]}</Badge>
        </section>
        <section aria-label="Review lane" style={{ border, borderRadius: 7, padding: "10px 12px" }}>
          <h3 style={{ ...mutedStyle, margin: "0 0 7px" }}>Reviews</h3>
          <Badge tone={!historical && view.review === "changes_requested" ? "warning" : "neutral"}>
            {reviewLabels[view.review]}
          </Badge>
        </section>
        <section aria-label="Merge lane" style={{ border, borderRadius: 7, padding: "10px 12px" }}>
          <h3 style={{ ...mutedStyle, margin: "0 0 7px" }}>Merge</h3>
          <Badge>{mergeLabels[view.merge]}</Badge>
        </section>
      </div>
      <p style={{ ...mutedStyle, margin: "8px 0 0" }}>
        Checks, reviews and merge eligibility are separate observations. Repository rules and the
        merge queue may add requirements.
      </p>
    </>
  );
}
