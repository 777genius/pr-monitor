import { elapsedMs, formatDuration, type WorkflowJob, type WorkflowRun } from "@pr-monitor/core";
import {
  Badge,
  border,
  cellStyle,
  ExecutionBadge,
  GitHubLink,
  mutedStyle,
  Timestamp,
  type SnapshotDisplayProps,
} from "./presentation.js";

type WorkflowProps = SnapshotDisplayProps & { readonly run: WorkflowRun };

function JobRow({
  job,
  now,
  historical,
  onOpenUrl,
}: SnapshotDisplayProps & { readonly job: WorkflowJob }) {
  const queueEnd =
    job.startedAt ??
    (["queued", "pending", "waiting", "requested"].includes(job.status) ? now : null);
  const executionEnd = job.completedAt ?? (job.status === "in_progress" ? now : null);
  return (
    <tr>
      <td style={{ ...cellStyle, overflowWrap: "anywhere" }}>
        <GitHubLink url={job.url} onOpenUrl={onOpenUrl}>
          {job.name}
        </GitHubLink>
      </td>
      <td style={cellStyle}>
        <ExecutionBadge status={job.status} conclusion={job.conclusion} historical={historical} />
      </td>
      <td style={{ ...cellStyle, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
        {formatDuration(elapsedMs(job.createdAt, queueEnd))}
      </td>
      <td style={{ ...cellStyle, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
        {formatDuration(elapsedMs(job.startedAt, executionEnd))}
      </td>
    </tr>
  );
}

function WorkflowJobs(props: WorkflowProps) {
  const { run } = props;
  if (run.jobs.length === 0) {
    return (
      <p style={{ ...mutedStyle, margin: "0 12px 12px" }}>
        No job timings available for this attempt.
      </p>
    );
  }
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
        <caption style={{ textAlign: "left", padding: "0 12px 8px", ...mutedStyle }}>
          Jobs for attempt {run.attempt}. Queue wait and execution are measured separately.
        </caption>
        <thead>
          <tr>
            {["Job", "Result", "Queue wait", "Execution"].map((heading) => (
              <th
                key={heading}
                scope="col"
                style={{ ...cellStyle, fontWeight: 600, whiteSpace: "nowrap" }}
              >
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {run.jobs.map((job) => (
            <JobRow key={job.id} {...props} job={job} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function WorkflowAttempt(props: WorkflowProps) {
  const { run, snapshot, onOpenUrl } = props;
  const previousHead = run.headSha !== snapshot.pullRequest.headSha;
  const historical = props.historical || previousHead;
  return (
    <section
      aria-label={`Workflow run ${run.id} attempt ${run.attempt}`}
      style={{ border, borderRadius: 7 }}
    >
      <div style={{ padding: "10px 12px", overflowWrap: "anywhere" }}>
        <strong>{run.name}</strong>{" "}
        <span style={mutedStyle}>
          Run {run.id} · Attempt {run.attempt}
        </span>{" "}
        <ExecutionBadge status={run.status} conclusion={run.conclusion} historical={historical} />
      </div>
      <div
        style={{
          padding: "0 12px 10px",
          display: "flex",
          gap: "4px 12px",
          flexWrap: "wrap",
          ...mutedStyle,
        }}
      >
        <code aria-label={`Head commit ${run.headSha}`}>Head {run.headSha.slice(0, 12)}</code>
        {previousHead ? <Badge>Previous head</Badge> : null}
        <span>
          Started <Timestamp value={run.startedAt} />
        </span>
        <GitHubLink url={run.url} onOpenUrl={onOpenUrl}>
          View run on GitHub
        </GitHubLink>
      </div>
      <WorkflowJobs
        {...props}
        historical={historical}
        now={previousHead ? snapshot.fetchedAt : props.now}
      />
    </section>
  );
}

export function WorkflowHistory(props: SnapshotDisplayProps) {
  const { snapshot } = props;
  const runs = snapshot.runs.toSorted(
    (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id || b.attempt - a.attempt,
  );
  return (
    <section aria-label="Workflow attempts" style={{ marginTop: 20 }}>
      <h3 style={{ margin: "0 0 8px", fontSize: 13 }}>Workflow attempts</h3>
      {runs.length === 0 ? (
        <p style={mutedStyle}>
          {snapshot.coverage.workflows === "complete"
            ? "No workflow runs reported for this head."
            : "Workflow run data is unavailable or incomplete."}
        </p>
      ) : null}
      <div style={{ display: "grid", gap: 8 }}>
        {runs.map((run) => (
          <WorkflowAttempt key={`${run.id}:${run.attempt}`} {...props} run={run} />
        ))}
      </div>
    </section>
  );
}
