import type { Lane, Span, WorkflowJob } from "../model.js";
import type { Group } from "./flow-types.js";
import { matchScore } from "./flow-matching.js";

function assignLanes(span: Span, groups: Group[], basesOf: Map<string, string[]>): void {
  const declared = [...groups];
  for (const [index, lane] of (span.lanes ?? []).entries()) {
    let best: Group | null = null;
    let score = 0;
    let ambiguous = false;
    for (const g of declared) {
      const s = matchScore(lane.name, basesOf.get(g.id)!);
      if (s > score) {
        [best, score] = [g, s];
        ambiguous = false;
      } else if (s > 0 && s === score) {
        ambiguous = true;
      }
    }
    if (best && !ambiguous) {
      best.jobs.push(lane);
    } else {
      let id = `job:${lane.id ?? lane.name}:${index}`;
      while (groups.some((g) => g.id === id)) {
        id += ":";
      }
      groups.push({ id, label: lane.name, needs: [], gated: false, jobs: [lane] });
    }
  }
}

export function declaredGroups(span: Span, workflow: WorkflowJob[]) {
  const groups: Group[] = [];
  const alias = new Map<string, Group>();
  for (const def of workflow) {
    // Duplicate definition IDs cannot establish a unique graph.
    if (alias.has(def.id)) {
      return null;
    }
    // Legacy Inflight definitions describe presentation groups by label.
    // Run-specific definitions retain distinct job identities.
    const legacyGroup =
      span.workflow === undefined ? groups.find((g) => g.label === def.label) : undefined;
    if (legacyGroup) {
      legacyGroup.needs = [...new Set([...legacyGroup.needs, ...def.needs])];
      alias.set(def.id, legacyGroup);
    } else {
      const g = {
        id: def.id,
        label: def.label,
        needs: [...new Set(def.needs)],
        gated: def.gated,
        jobs: [] as Lane[],
      };
      groups.push(g);
      alias.set(def.id, g);
    }
  }
  const basesOf = new Map(
    groups.map((g) => [
      g.id,
      [...new Set([g.label, ...workflow.flatMap((d) => (alias.get(d.id) === g ? d.bases : []))])],
    ]),
  );
  assignLanes(span, groups, basesOf);
  return { groups, alias, basesOf };
}

export function visibleGroups(
  span: Span,
  groups: Group[],
  basesOf: Map<string, string[]>,
  jobDurations: Record<string, number[]>,
): Group[] {
  const running = span.end === null;
  const skipped = span.skipped ?? [];
  const wasSkipped = (group: Group) =>
    skipped.some((name) => matchScore(name, basesOf.get(group.id) ?? [group.label]) > 0);
  const ranHere = (group: Group) =>
    Object.keys(jobDurations).some(
      (key) =>
        key.startsWith(`${span.kind}:`) &&
        matchScore(key.slice(span.kind.length + 1), basesOf.get(group.id) ?? [group.label]) > 0,
    );
  return groups.filter(
    (group) =>
      group.jobs.length > 0 || (running && !group.gated && !wasSkipped(group) && ranHere(group)),
  );
}
