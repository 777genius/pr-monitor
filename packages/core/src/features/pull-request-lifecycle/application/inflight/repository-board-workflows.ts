import { runSpan } from "./repository-board-span.js";
import { historicalCiSpans, queueCiSpans } from "./repository-board-run-history.js";
import type {
  RepositoryBoardPullRequest,
  RepositoryBoardSnapshot,
} from "../models/repository-board.js";
import { hasText } from "./upstream/src/lib/text.js";
import type { WorkflowRun } from "../models/snapshot.js";
import type { Pr as InflightPr, Span } from "./upstream/src/model.js";

export function ciSpans(pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot): Span[] {
  const expected = pr.state === "merged" ? pr.mergeCommitSha : pr.headSha;
  const runs = (pr.ci?.runs ?? []).filter(
    (run) => expected !== null && run.headSha.toLowerCase() === expected.toLowerCase(),
  );
  const latest = new Map<number, number>();
  for (const run of runs) {
    latest.set(run.id, Math.max(latest.get(run.id) ?? 0, run.attempt));
  }
  const unique = new Map<string, Span>();
  for (const span of [...historicalCiSpans(pr, board), ...queueCiSpans(pr, board)]) {
    if (hasText(span.id)) {
      unique.set(span.id, span);
    }
  }
  for (const run of runs) {
    if (pr.ci?.stale === true && run.status !== "completed") {
      continue;
    }
    const span = runSpan(
      run,
      pr,
      board,
      !(pr.ci?.stale === true) && run.attempt === latest.get(run.id),
    );
    if (span !== null && hasText(span.id)) {
      unique.set(span.id, span);
    }
  }
  return [...unique.values()].toSorted(
    (a, b) => Date.parse(a.start) - Date.parse(b.start) || (a.id ?? "").localeCompare(b.id ?? ""),
  );
}

function readyPolicy(pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot): boolean {
  const ci = pr.ci;
  return !(
    pr.state !== "open" ||
    pr.draft ||
    pr.queue ||
    !pr.reviewThreadsComplete ||
    pr.reviewThreads.some((thread) => !thread.isResolved && !thread.isOutdated) ||
    board.coverage.metadata !== "complete" ||
    board.coverage.timeline !== "complete" ||
    !pr.timelineComplete ||
    !ci ||
    ci.stale === true ||
    !(ci.mergeStateConfirmed === true) ||
    ci.coverage !== "complete" ||
    ci.checksCoverage !== "complete"
  );
}

export function readyEvidence(
  pr: RepositoryBoardPullRequest,
  board: RepositoryBoardSnapshot,
  spans: Span[],
): { ready: boolean; start: string | null } {
  const ci = pr.ci;
  if (!readyPolicy(pr, board) || !ci) {
    return { ready: false, start: null };
  }
  const checks = ci.checks ?? [];
  if (
    !checks.length ||
    checks.some(
      (check) =>
        check.headSha.toLowerCase() !== pr.headSha.toLowerCase() ||
        check.status !== "completed" ||
        check.conclusion !== "success",
    )
  ) {
    return { ready: false, start: null };
  }
  const latest = new Map<number, WorkflowRun>();
  for (const run of ci.runs) {
    const previous = latest.get(run.id);
    if (!previous || run.attempt > previous.attempt) {
      latest.set(run.id, run);
    }
  }
  if (
    [...latest.values()].some(
      (run) =>
        run.headSha.toLowerCase() !== pr.headSha.toLowerCase() ||
        run.status !== "completed" ||
        run.conclusion !== "success" ||
        run.jobsCoverage !== "complete" ||
        !run.jobs.length ||
        run.jobs.some(
          (job) =>
            job.status !== "completed" || !["success", "skipped"].includes(job.conclusion ?? ""),
        ),
    )
  ) {
    return { ready: false, start: null };
  }
  const current = spans.filter((span) => span.current === true && span.kind === "checks");
  if (
    current.length !== latest.size ||
    current.some((span) => span.outcome !== "success" || !hasText(span.end))
  ) {
    return { ready: false, start: null };
  }
  // The most recent policy-related change may be later than green checks; this
  // slice does not yet know its timestamp, so do not claim a ready-since time.
  return { ready: true, start: null };
}

export function workflowReports(
  pr: RepositoryBoardPullRequest,
  board: RepositoryBoardSnapshot,
): NonNullable<InflightPr["workflowReports"]> {
  if (pr.ci?.stale === true || (pr.state !== "open" && pr.state !== "merged")) {
    return [];
  }
  const expected = pr.state === "merged" ? pr.mergeCommitSha : pr.headSha;
  if (!hasText(expected) || (pr.state === "merged" && pr.baseBranch !== board.defaultBranch)) {
    return [];
  }
  const latest = new Map<number, WorkflowRun>();
  for (const run of pr.ci?.runs ?? []) {
    if (run.headSha.toLowerCase() !== expected.toLowerCase()) {
      continue;
    }
    if (
      pr.state === "merged" &&
      (!hasText(pr.mergedAt) || Date.parse(run.createdAt) < Date.parse(pr.mergedAt))
    ) {
      continue;
    }
    const old = latest.get(run.id);
    if (!old || old.attempt < run.attempt) {
      latest.set(run.id, run);
    }
  }
  return [...latest.values()].map((run) => ({
    key: JSON.stringify([board.repositoryId, run.workflowId, run.id, run.attempt, run.headSha]),
    label: run.name,
    status: run.status,
    conclusion: run.conclusion,
    url: run.url,
    kind: pr.state === "merged" ? "verify" : "checks",
  }));
}
