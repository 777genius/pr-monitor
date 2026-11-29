import { elapsedMs, formatDuration, type Check, type Review } from "@pr-monitor/core";
import {
  Badge,
  border,
  cellStyle,
  ExecutionBadge,
  GitHubLink,
  mutedStyle,
  readableStatus,
  Timestamp,
  type SnapshotDisplayProps,
} from "./presentation.js";

function CheckRow({
  check,
  snapshot,
  now,
  historical,
  onOpenUrl,
}: SnapshotDisplayProps & { readonly check: Check }) {
  const previousHead = check.headSha !== snapshot.pullRequest.headSha;
  const observedAt = previousHead ? snapshot.fetchedAt : now;
  const end = check.completedAt ?? (check.status === "in_progress" ? observedAt : null);
  return (
    <tr>
      <td style={cellStyle}>
        <GitHubLink url={check.url} onOpenUrl={onOpenUrl}>
          {check.name}
        </GitHubLink>
        {previousHead ? (
          <>
            {" "}
            <Badge>Previous head</Badge>
          </>
        ) : null}
        <div style={mutedStyle}>{check.context}</div>
      </td>
      <td style={cellStyle}>
        <ExecutionBadge
          status={check.status}
          conclusion={check.conclusion}
          historical={historical || previousHead}
        />
      </td>
      <td style={{ ...cellStyle, whiteSpace: "nowrap" }}>
        {formatDuration(elapsedMs(check.startedAt, end))}
      </td>
    </tr>
  );
}

export function CheckHistory(props: SnapshotDisplayProps) {
  const { snapshot } = props;
  return (
    <section aria-label="Checks" style={{ marginTop: 20 }}>
      <h3 style={{ fontSize: 13, margin: "0 0 8px" }}>Checks and commit statuses</h3>
      {snapshot.checks.length === 0 ? (
        <p style={mutedStyle}>
          {snapshot.coverage.checks === "complete"
            ? "No checks reported for this head."
            : "Check data is unavailable or incomplete."}
        </p>
      ) : (
        <div style={{ overflowX: "auto", border, borderRadius: 7 }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr>
                {["Check", "Result", "Execution"].map((label) => (
                  <th key={label} scope="col" style={{ ...cellStyle, fontWeight: 600 }}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {snapshot.checks.map((check) => (
                <CheckRow key={check.id} {...props} check={check} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ReviewRow({
  review,
  snapshot,
  onOpenUrl,
}: SnapshotDisplayProps & { readonly review: Review }) {
  return (
    <li style={{ borderLeft: border, padding: "4px 0 4px 12px" }}>
      <GitHubLink url={review.url} onOpenUrl={onOpenUrl}>
        {review.author}
      </GitHubLink>{" "}
      <Badge>{readableStatus(review.state)}</Badge>
      {review.commitSha !== snapshot.pullRequest.headSha ? (
        <>
          {" "}
          <Badge>{review.commitSha === null ? "Head unknown" : "Previous head"}</Badge>
        </>
      ) : null}
      <div style={mutedStyle}>
        <Timestamp value={review.submittedAt} />
      </div>
    </li>
  );
}

export function ReviewHistory(props: SnapshotDisplayProps) {
  const { snapshot } = props;
  const reviews = snapshot.reviews.toSorted(
    (a, b) => (b.submittedAt ?? "").localeCompare(a.submittedAt ?? "") || b.id - a.id,
  );
  return (
    <section aria-label="Review history" style={{ marginTop: 20 }}>
      <h3 style={{ fontSize: 13, margin: "0 0 8px" }}>Review history</h3>
      {reviews.length === 0 ? (
        <p style={mutedStyle}>
          {snapshot.coverage.reviews === "complete"
            ? "No submitted reviews."
            : "Review data is unavailable or incomplete."}
        </p>
      ) : (
        <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>
          {reviews.map((review) => (
            <ReviewRow key={review.id} {...props} review={review} />
          ))}
        </ol>
      )}
    </section>
  );
}
