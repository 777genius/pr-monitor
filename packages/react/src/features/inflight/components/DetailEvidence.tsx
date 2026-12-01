import { useOpenUrl } from "../lib/context.js";
import { formatClock, ms } from "../lib/time.js";
import { hasNonZeroNumber, hasText } from "../lib/values.js";
import type { Pr, Snapshot } from "../model.js";
import { BuiltImages } from "./ImageList.js";

export function WorkflowOutcomes({ pr }: { pr: Pr }) {
  const openUrl = useOpenUrl();
  if (!hasNonZeroNumber(pr.workflowReports?.length)) {
    return null;
  }
  return (
    <section>
      <h3>Current workflow outcomes</h3>
      <dl className="facts">
        {pr.workflowReports.map((run) => (
          <div className="fact-row" key={run.key}>
            <dt>{run.label}</dt>
            <dd>
              <a
                href={run.url}
                target="_blank"
                rel="noreferrer"
                onClick={(event) => {
                  event.preventDefault();
                  openUrl(run.url);
                }}
              >
                {run.status === "completed" ? (run.conclusion ?? "unknown") : run.status}
              </a>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function ProductionTarget({ pr, snap }: { pr: Pr; snap: Snapshot }) {
  const evidence = pr.productionEvidence;
  if (!evidence) {
    return null;
  }
  return (
    <section>
      <h3>Selected production target</h3>
      <p>
        {evidence.environment} · {evidence.state.replaceAll("-", " ")}
      </p>
      {hasText(evidence.commit) && (
        <p className="num">Observed commit: {evidence.commit.slice(0, 12)}</p>
      )}
      {hasText(evidence.buildKey) &&
        hasNonZeroNumber(snap.registry.builds[evidence.buildKey]?.length) && (
          <BuiltImages
            builds={snap.registry.builds[evidence.buildKey] ?? []}
            registry={snap.registry}
          />
        )}
    </section>
  );
}

export function DeploymentReports({ pr }: { pr: Pr }) {
  if (!hasNonZeroNumber(pr.deploymentReports?.length)) {
    return null;
  }
  return (
    <section>
      <h3>Reported GitHub deployments</h3>
      <p>These statuses do not establish what is currently live.</p>
      <dl className="facts">
        {pr.deploymentReports.map((report) => (
          <div className="fact-row" key={report.id}>
            <dt>{report.environment}</dt>
            <dd>
              {report.state}
              {hasText(report.at) && <span className="num"> · {formatClock(ms(report.at))}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
