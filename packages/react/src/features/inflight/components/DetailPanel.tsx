import type { Row } from "../lib/derive.js";
import type { Snapshot } from "../model.js";
import { DetailContext } from "./DetailContext.js";
import { DeploymentReports, ProductionTarget, WorkflowOutcomes } from "./DetailEvidence.js";
import { DetailHeader } from "./DetailHeader.js";
import { DetailPath } from "./DetailPath.js";
import { AgentCard, LocalCard } from "./PanelCards.js";

interface Props {
  row: Row;
  snap: Snapshot;
  now: number;
  onClose: () => void;
  onOpenRun: (pr: number, spanKey: string) => void;
}

function LocalEvidence({ row, now }: { row: Row; now: number }) {
  const { pr, sessions } = row;
  if (sessions.length === 0 && !pr.local && pr.evidenceCoverage?.agents !== "partial") {
    return null;
  }
  return (
    <section>
      {sessions.map((s) => (
        <AgentCard
          key={s.id}
          session={s}
          branch={pr.branch}
          now={now}
          showObservedTokens={pr.evidenceCoverage !== undefined}
        />
      ))}
      {pr.local && <LocalCard local={pr.local} now={now} />}
      {pr.evidenceCoverage?.agents === "partial" && (
        <p className="path-sub muted">
          Local agent evidence is partial; some registered worktrees or recent sessions could not be
          read
        </p>
      )}
    </section>
  );
}

export function DetailPanel({ row, snap, now, onClose, onOpenRun }: Props) {
  return (
    <aside className="panel" aria-label={`PR ${row.pr.number}`}>
      {/* The header remains a direct DOM child so it sticks for the whole panel scroll. */}
      <DetailHeader row={row} onClose={onClose} />
      <LocalEvidence row={row} now={now} />
      <DetailPath row={row} snap={snap} now={now} onOpenRun={onOpenRun} />
      <WorkflowOutcomes pr={row.pr} />
      <ProductionTarget pr={row.pr} snap={snap} />
      <DeploymentReports pr={row.pr} />
      <DetailContext row={row} />
    </aside>
  );
}
