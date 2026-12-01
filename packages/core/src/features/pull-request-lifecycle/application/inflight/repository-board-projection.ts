import { hasText } from "./upstream/src/lib/text.js";
import type { RepositoryBoardPullRequest, RepositoryBoardSnapshot } from "../models/repository-board.js";
import { projectProduction } from "./production-projection.js";
import { comparableJobHistory, historyForSpan } from "./upstream/src/lib/history.js";
import type { Conclusion, ExecutionStatus, WorkflowRun } from "../models/snapshot.js";
import type { Snapshot as InflightSnapshot, Pr as InflightPr, Marker as InflightMarker, Outcome, Span, Lane } from "./upstream/src/model.js";

function mapMarker(pr: RepositoryBoardPullRequest): InflightMarker[] {
  const markers: InflightMarker[] = [
    { kind: "opened", at: pr.createdAt, label: "Opened", ok: true },
  ];
  for (const event of pr.timeline) {
    if (event.kind === "enqueued") {markers.push({ kind: "enqueued", at: event.createdAt, label: "Added to merge queue", ok: true });}
    else if (event.kind === "ejected") {markers.push({ kind: "ejected", at: event.createdAt, label: event.reason ?? "Removed from merge queue", ok: false });}
    else if (event.kind === "merged") {markers.push({ kind: "merged", at: event.createdAt, label: "Merged", ok: true });}
    else if ((event.kind === "commit" || event.kind === "head-updated") && hasText(event.commitSha)) {markers.push({ kind: "commit", at: event.createdAt, label: event.commitSha.slice(0, 7), ok: true });}
  }
  if (hasText(pr.mergedAt) && !markers.some((marker) => marker.kind === "merged"))
    {markers.push({ kind: "merged", at: pr.mergedAt, label: "Merged", ok: true });}
  return markers.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

function outcome(status: ExecutionStatus, conclusion: Conclusion | null): Outcome | null {
  if (status === "in_progress") {return "running";}
  if (status === "queued" || status === "waiting" || status === "pending" || status === "requested") {return "queued";}
  if (status !== "completed") {return null;}
  if (conclusion === "success" || conclusion === "failure" || conclusion === "cancelled") {return conclusion;}
  return conclusion === "timed_out" || conclusion === "startup_failure" ? "failure" : null;
}

function runSpan(run: WorkflowRun, pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot, current: boolean): Span | null {
  const kind = pr.state === "merged" ? "verify" : "checks";
  const expected = kind === "verify" ? pr.mergeCommitSha : pr.headSha;
  if (!hasText(expected) || run.headSha.toLowerCase() !== expected.toLowerCase()) {return null;}
  if (kind === "verify" && (pr.baseBranch !== board.defaultBranch || !hasText(pr.mergedAt) ||
      Date.parse(run.createdAt) < Date.parse(pr.mergedAt))) {return null;}
  const result = outcome(run.status, run.conclusion);
  if (!result) {return null;}
  // A later rerun may have the original run's createdAt. Do not use it as its queue timestamp.
  const start = result === "queued" ? (run.attempt === 1 ? run.createdAt : null) : run.startedAt;
  if (!hasText(start) || !Number.isFinite(Date.parse(start))) {return null;}
  const startMs = Date.parse(start);
  const wall = Date.parse(board.generatedAt);
  if (startMs > wall) {return null;}
  let end: string | null = null;
  if (run.status === "completed") {
    if (run.jobsCoverage !== "complete" || !run.jobs.length || run.jobs.some((job) => job.status !== "completed")) {return null;}
    const relevant = run.jobs.filter((job) => job.conclusion !== "skipped");
    if (!relevant.length || relevant.some((job) => !hasText(job.completedAt) || !Number.isFinite(Date.parse(job.completedAt)) || Date.parse(job.completedAt) > wall)) {return null;}
    const latest = Math.max(...relevant.map((job) => Date.parse(job.completedAt!)));
    if (latest < startMs) {return null;}
    end = new Date(latest).toISOString();
  }
  const lanes: Lane[] = run.jobs.flatMap((job) => {
    const state = outcome(job.status, job.conclusion);
    const jobStart = job.startedAt;
    if (!state || !hasText(jobStart) || !Number.isFinite(Date.parse(jobStart)) || Date.parse(jobStart) > wall) {return [];}
    const jobEnd = job.status === "completed" ? job.completedAt : null;
    if (job.status === "completed" && (!hasText(jobEnd) || !Number.isFinite(Date.parse(jobEnd)) || Date.parse(jobEnd) < Date.parse(jobStart) || Date.parse(jobEnd) > wall)) {return [];}
    return [{ id: String(job.id), name: job.name, start: jobStart, end: jobEnd, outcome: state, url: job.url ?? "" }];
  });
  return {
    id: JSON.stringify([board.repositoryId, run.workflowId, run.id, run.attempt, run.headSha, kind]),
    current,
    historyKey: run.definition?.commitSha === run.headSha && hasText(run.event)
      ? JSON.stringify([board.repositoryId, run.workflowId, run.definition.blobSha, run.event, run.attempt === 1 ? "first" : "rerun"])
      : null,
    trainingEligible: run.status === "completed" && run.conclusion === "success" && run.jobsCoverage === "complete" &&
      run.jobs.every((job) => job.status === "completed" && (job.conclusion === "skipped" || (job.conclusion === "success" && !!hasText(job.startedAt) && !!hasText(job.completedAt)))) &&
      lanes.length === run.jobs.filter((job) => job.conclusion !== "skipped").length,
    workflow: run.definition?.commitSha === run.headSha
      ? run.definition.jobs.map((job) => ({ ...job, bases: [...job.bases], needs: [...job.needs] }))
      : null,
    kind,
    start,
    end,
    outcome: result,
    label: run.name,
    url: run.url,
    lanes,
    skipped: run.jobs.filter((job) => job.conclusion === "skipped").map((job) => job.name),
  };
}

function ciSpans(pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot): Span[] {
  const expected = pr.state === "merged" ? pr.mergeCommitSha : pr.headSha;
  const runs = (pr.ci?.runs ?? []).filter((run) => expected !== null && run.headSha.toLowerCase() === expected.toLowerCase());
  const latest = new Map<number, number>();
  for (const run of runs) {latest.set(run.id, Math.max(latest.get(run.id) ?? 0, run.attempt));}
  const unique = new Map<string, Span>();
  for (const run of runs) {
    if ((pr.ci?.stale === true) && run.status !== "completed") {continue;}
    const span = runSpan(run, pr, board, !(pr.ci?.stale === true) && run.attempt === latest.get(run.id));
    if (span !== null && hasText(span.id)) {unique.set(span.id, span);}
  }
  return [...unique.values()].sort((a, b) => Date.parse(a.start) - Date.parse(b.start) || (a.id ?? "").localeCompare(b.id ?? ""));
}

function localBranch(pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot): InflightPr["local"] {
  if (pr.state !== "open" || pr.headRepositoryId !== board.repositoryId) {return null;}
  const worktrees = observedWorktrees(board);
  const branchMatches = worktrees.filter((candidate) => candidate.branch === pr.headBranch);
  const exactMatches = branchMatches.filter((candidate) =>
    candidate.upstream?.ref === `origin/${pr.headBranch}` &&
    candidate.upstream.sha.toLowerCase() === pr.headSha.toLowerCase());
  const selected = board.localWorktree
    ? exactMatches.find((candidate) => candidate.worktreeId === board.localWorktree!.worktreeId)
    : undefined;
  const local = selected ?? (exactMatches.length === 1
    ? exactMatches[0]!
    : exactMatches.length === 0 && branchMatches.length === 1
      ? branchMatches[0]!
      : null);
  if (!local) {return null;}
  const upstream = local.upstream;
  const trackingVerified = upstream !== null &&
    upstream.ref === `origin/${pr.headBranch}` &&
    upstream.sha.toLowerCase() === pr.headSha.toLowerCase();
  const baseVerified = !!local.defaultBase && !!hasText(board.defaultBranch) && pr.baseBranch === board.defaultBranch &&
    local.defaultBase.ref === `origin/${board.defaultBranch}` && !!hasText(pr.baseSha) &&
    local.defaultBase.sha.toLowerCase() === pr.baseSha.toLowerCase();
  const preview = local.conflictPreview;
  const mergeChecked = baseVerified && !!preview && preview.headSha.toLowerCase() === local.headSha.toLowerCase() &&
    preview.baseSha.toLowerCase() === pr.baseSha.toLowerCase();
  return {
    worktree: local.label,
    unpushed: trackingVerified ? upstream.ahead : null,
    uncommitted: local.uncommitted,
    behindMaster: baseVerified ? local.defaultBase.behind : null,
    trackingVerified,
    submodulesExcluded: true,
    agentCommands: (() => {
      if (!trackingVerified) {return [];}
      const now = Date.parse(board.generatedAt);
      const start = Date.parse(pr.createdAt);
      const transcript = (board.localSessions ?? [])
        .filter((session) => session.worktreeId === local.worktreeId && session.state === "running" &&
          Number.isFinite(Date.parse(session.observedAt)) &&
          Date.parse(session.observedAt) <= now + 5_000 &&
          now - Date.parse(session.observedAt) <= 2 * 60_000)
        .flatMap((session) => session.commands ?? [])
        .filter((command) => command.branch === pr.headBranch && Number.isFinite(Date.parse(command.startedAt)) &&
          Date.parse(command.startedAt) >= start && Date.parse(command.startedAt) <= now)
        .map((command) => ({ command: command.command.slice(0, 80), startedAt: command.startedAt }));
      const processes = (board.localProcesses ?? [])
        .filter((process) => process.worktreeId === local.worktreeId && process.branch === pr.headBranch &&
          Number.isSafeInteger(process.pid) && process.pid > 0 &&
          Number.isFinite(Date.parse(process.observedAt)) &&
          Date.parse(process.observedAt) <= now + 5_000 &&
          now - Date.parse(process.observedAt) <= 2 * 60_000 &&
          Number.isFinite(Date.parse(process.startedAt)) &&
          Date.parse(process.startedAt) >= start && Date.parse(process.startedAt) <= now &&
          process.command.trim().length > 0)
        .map((process) => ({
          command: `${process.tool}: ${process.command}`.slice(0, 80),
          startedAt: process.startedAt,
        }));
      const unique = new Map<string, { command: string; startedAt: string }>();
      for (const command of [...transcript, ...processes]) {
        const key = JSON.stringify([command.command, command.startedAt]);
        if (!unique.has(key)) {unique.set(key, command);}
      }
      return [...unique.values()].slice(0, 10);
    })(),
    conflicts: mergeChecked ? [...new Set(preview.paths)] : [],
    mergeChecked,
  };
}

/** A ready row is an observation of provider policy and complete current checks, not permission to merge.
 * No elapsed ready interval is invented when a status provider supplies no completion timestamp.
 */
function readyEvidence(pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot, spans: Span[]): { ready: boolean; start: string | null } {
  const ci = pr.ci;
  if (pr.state !== "open" || pr.draft || pr.queue || !pr.reviewThreadsComplete ||
      pr.reviewThreads.some((thread) => !thread.isResolved && !thread.isOutdated) ||
      board.coverage.metadata !== "complete" || board.coverage.timeline !== "complete" ||
      !pr.timelineComplete || !ci || (ci.stale === true) || !(ci.mergeStateConfirmed === true) ||
      ci.coverage !== "complete" || ci.checksCoverage !== "complete") {return { ready: false, start: null };}
  const checks = ci.checks ?? [];
  if (!checks.length || checks.some((check) => check.headSha.toLowerCase() !== pr.headSha.toLowerCase() ||
      check.status !== "completed" || check.conclusion !== "success")) {return { ready: false, start: null };}
  const latest = new Map<number, WorkflowRun>();
  for (const run of ci.runs) {
    const previous = latest.get(run.id);
    if (!previous || run.attempt > previous.attempt) {latest.set(run.id, run);}
  }
  if ([...latest.values()].some((run) => run.headSha.toLowerCase() !== pr.headSha.toLowerCase() ||
      run.status !== "completed" || run.conclusion !== "success" || run.jobsCoverage !== "complete" ||
      !run.jobs.length || run.jobs.some((job) => job.status !== "completed" || !["success", "skipped"].includes(job.conclusion ?? ""))))
    {return { ready: false, start: null };}
  const current = spans.filter((span) => span.current === true && span.kind === "checks");
  if (current.length !== latest.size || current.some((span) => span.outcome !== "success" || !hasText(span.end)))
    {return { ready: false, start: null };}
  // The most recent policy-related change may be later than green checks; this
  // slice does not yet know its timestamp, so do not claim a ready-since time.
  return { ready: true, start: null };
}

function observedWorktrees(board: RepositoryBoardSnapshot): NonNullable<RepositoryBoardSnapshot["localWorktrees"]> {
  return board.localWorktrees !== undefined && board.localWorktrees.length > 0
    ? board.localWorktrees
    : board.localWorktree ? [board.localWorktree] : [];
}

function hasLocalAgentEvidence(board: RepositoryBoardSnapshot): boolean {
  return (board.localSessions?.length ?? 0) > 0 || (board.localProcesses?.length ?? 0) > 0;
}

function latestLocalObservationAt(board: RepositoryBoardSnapshot): string {
  const generated = Date.parse(board.generatedAt);
  const observations = [
    board.localWorktree?.observedAt,
    ...(board.localWorktrees ?? []).map((worktree) => worktree.observedAt),
    ...(board.localSessions ?? []).map((session) => session.observedAt),
    ...(board.localProcesses ?? []).map((process) => process.observedAt),
  ].filter((value): value is string =>
    typeof value === "string" && Number.isFinite(Date.parse(value)) && Date.parse(value) <= generated + 5_000,
  );
  return observations.sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1) ?? "";
}

function localAgentCoverage(board: RepositoryBoardSnapshot, hasEvidence: boolean): "complete" | "partial" | "unavailable" {
  if (board.coverage.localSessions === "partial" ||
      board.coverage.localWorktrees === "partial" ||
      board.coverage.localProcesses === "partial") {return "partial";}
  if (board.coverage.localWorktrees === "complete" && board.coverage.localProcesses === "complete" &&
      (board.coverage.localSessions === "complete" || board.coverage.localSessions === "unavailable")) {return "complete";}
  // A complete transcript scan cannot establish the absence of a running process.
  if (hasEvidence || (board.coverage.localWorktrees === "complete" &&
      board.coverage.localSessions === "complete")) {return "partial";}
  return "unavailable";
}

function projectLocalSessions(board: RepositoryBoardSnapshot, prs: InflightPr[]): InflightSnapshot["sessions"] {
  const worktrees = observedWorktrees(board);
  if (!worktrees.length || !((board.localSessions?.length ?? 0) > 0)) {return [];}
  const now = Date.parse(board.generatedAt);
  const sessions: InflightSnapshot["sessions"] = [];
  const seen = new Set<string>();
  const rowsByNumber = new Map(prs.map((row) => [row.number, row]));
  const clampIntervals = (
    intervals: readonly (readonly [string, string])[],
    start: number,
  ): Array<[string, string]> => {
    const projected: Array<[string, string]> = [];
    for (const [first, last] of intervals.slice(0, 300)) {
      const a = Date.parse(first), b = Date.parse(last);
      if (!Number.isFinite(a) || !Number.isFinite(b) || b < a || b < start || a > now) {continue;}
      projected.push([
        new Date(Math.max(a, start)).toISOString(),
        new Date(Math.min(b, now)).toISOString(),
      ]);
    }
    return projected.sort((a, b) => a[0].localeCompare(b[0]));
  };
  const clampMessage = (
    message: { role: "user" | "agent"; text: string; at: string } | null,
    start: number,
  ) => {
    if (!message || !message.text.trim()) {return null;}
    const at = Date.parse(message.at);
    if (!Number.isFinite(at) || at < start || at > now) {return null;}
    return { role: message.role, text: message.text.slice(0, 280), at: new Date(at).toISOString() };
  };
  for (const local of worktrees) {
    for (const source of (board.localSessions ?? []).slice(0, 12)) {
      const sourceKey = JSON.stringify([local.worktreeId, source.id]);
      const observedAt = Date.parse(source.observedAt);
      if (source.worktreeId !== local.worktreeId || seen.has(sourceKey) || !source.id ||
          !Number.isFinite(observedAt) || observedAt > now + 5_000 || now - observedAt > 2 * 60_000) {continue;}

      const sourceBranches = new Set([
        ...(hasText(source.branch) ? [source.branch] : []),
        ...Object.keys(source.branchActivity),
      ]);
      const explicitLinks = new Set((source.linkedPullRequestNumbers ?? [])
        .filter((number) => Number.isSafeInteger(number) && number > 0));
      const sameRepositoryOpen = board.pullRequests.filter((pr) =>
        pr.state === "open" && pr.headRepositoryId === board.repositoryId);
      const linkedRows = sameRepositoryOpen.flatMap((pr) => {
        const explicitlyLinked = explicitLinks.has(pr.number);
        const sameBranch = sameRepositoryOpen.filter((candidate) => candidate.headBranch === pr.headBranch);
        const upstream = local.upstream;
        const exactHead = upstream
          ? sameBranch.filter((candidate) =>
              upstream.ref === `origin/${candidate.headBranch}` &&
              upstream.sha.toLowerCase() === candidate.headSha.toLowerCase())
          : [];
        const branchLinked = sourceBranches.has(pr.headBranch) &&
          exactHead.length === 1 && exactHead[0]?.number === pr.number;
        if (!explicitlyLinked && !branchLinked) {return [];}
        const row = rowsByNumber.get(pr.number);
        return row ? [{ pr, row }] : [];
      });
      if (!linkedRows.length) {continue;}

      const sessionWindowStart = Math.max(
        Date.parse(board.windowStart),
        Math.min(...linkedRows.map(({ pr }) => Date.parse(pr.createdAt))),
      );
      if (!Number.isFinite(sessionWindowStart)) {continue;}
      const activity = clampIntervals(source.activity, sessionWindowStart);
      if (!activity.length) {continue;}
      const sourceStart = Date.parse(source.start);
      const sourceEnd = Date.parse(source.end);
      const sessionStart = Math.max(
        sessionWindowStart,
        Number.isFinite(sourceStart) ? sourceStart : Date.parse(activity[0]![0]),
        Date.parse(activity[0]![0]),
      );
      const activityEnd = activity.reduce(
        (latest, interval) => interval[1] > latest ? interval[1] : latest,
        activity[0]![1],
      );
      const sessionEnd = Math.min(
        now,
        Number.isFinite(sourceEnd) ? sourceEnd : Date.parse(activityEnd),
        Date.parse(activityEnd),
      );
      if (!Number.isFinite(sessionStart) || !Number.isFinite(sessionEnd) || sessionEnd < sessionStart) {continue;}
      const branchActivity: Record<string, Array<[string, string]>> = {};
      for (const [branch, intervals] of Object.entries(source.branchActivity).slice(0, 20)) {
        if (!branch || branch.length > 200 || /[\u0000-\u001f\u007f]/.test(branch)) {continue;}
        const projected = clampIntervals(intervals, sessionWindowStart);
        if (projected.length) {branchActivity[branch] = projected;}
      }
      const recent = source.recent.slice(-6).flatMap((message) => {
        const projected = clampMessage(message, sessionWindowStart);
        return projected ? [projected] : [];
      });
      const lastWords = clampMessage(source.lastWords, sessionWindowStart);
      seen.add(sourceKey);
      const id = sourceKey;
      const folder = source.folder
        .replaceAll("\\", "/")
        .split("/")
        .filter((part) => part.length > 0 && part !== "." && part !== "..")
        .slice(-3)
        .join("/")
        .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "")
        .slice(0, 120) || local.label;
      sessions.push({
        id,
        tool: source.tool,
        title: source.title.trim().slice(0, 120) || "Local session",
        folder,
        branch: (source.branch?.trim().slice(0, 200) ?? "") || null,
        state: source.state,
        model: (source.model?.trim().slice(0, 120) ?? "") || null,
        start: new Date(sessionStart).toISOString(),
        end: new Date(sessionEnd).toISOString(),
        activity,
        branchActivity,
        lastWords,
        recent,
        activity_state: source.activityState,
        costUsd: Number.isFinite(source.costUsd) && source.costUsd !== null && source.costUsd >= 0
          ? Math.round(source.costUsd * 10_000) / 10_000 : null,
        tokens: Number.isSafeInteger(source.tokens) && source.tokens !== null && source.tokens >= 0
          ? source.tokens : null,
        contextPct: Number.isFinite(source.contextPct) && source.contextPct !== null &&
          source.contextPct >= 0 && source.contextPct <= 100 ? source.contextPct : null,
      });
      for (const { row } of linkedRows) {
        if (!row.sessionIds.includes(id)) {row.sessionIds.push(id);}
        if (row.evidenceCoverage) {row.evidenceCoverage.agents = localAgentCoverage(board, true);}
      }
    }
  }
  return sessions;
}

function localMarkers(pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot): InflightMarker[] {
  if (pr.state !== "open" || pr.headRepositoryId !== board.repositoryId) {return [];}
  const worktrees = observedWorktrees(board);
  const wall = Date.parse(board.generatedAt);
  const createdAt = Date.parse(pr.createdAt);
  const windowStart = Date.parse(board.windowStart);
  const start = Math.max(createdAt, windowStart);
  if (!Number.isFinite(wall) || !Number.isFinite(createdAt) || !Number.isFinite(windowStart) ||
      !Number.isFinite(start)) {return [];}
  const registeredWorktrees = new Set(worktrees.map((local) => local.worktreeId));
  const sessions = (board.localSessions ?? []).filter((session) => {
    const observedAt = Date.parse(session.observedAt);
    if (!registeredWorktrees.has(session.worktreeId) || !Number.isFinite(observedAt) ||
        observedAt > wall + 5_000 || wall - observedAt > 2 * 60_000) {return false;}
    const explicitlyLinked = session.linkedPullRequestNumbers?.includes(pr.number) === true;
    const sameBranch = board.pullRequests.filter((candidate) =>
      candidate.state === "open" && candidate.headRepositoryId === board.repositoryId &&
      candidate.headBranch === pr.headBranch);
    const exactHead = sameBranch.filter((candidate) =>
      worktrees.some((local) =>
        local.worktreeId === session.worktreeId &&
        local.upstream?.ref === `origin/${candidate.headBranch}` &&
        local.upstream.sha.toLowerCase() === candidate.headSha.toLowerCase()));
    const branchLinked = exactHead.length === 1 && exactHead[0]?.number === pr.number &&
      (session.branch === pr.headBranch || Object.hasOwn(session.branchActivity, pr.headBranch));
    return explicitlyLinked || branchLinked;
  });
  const allowedWorktrees = new Set(sessions.map((session) => session.worktreeId));
  if (!allowedWorktrees.size) {return [];}
  const markers: InflightMarker[] = [];
  const seen = new Set<string>();
  for (const session of sessions) {
    if (!allowedWorktrees.has(session.worktreeId)) {continue;}
    for (const event of session.events ?? []) {
      const at = Date.parse(event.at);
      if (event.branch !== pr.headBranch || !Number.isFinite(at) || at < start || at > wall) {continue;}
      const key = JSON.stringify([session.worktreeId, event.kind, event.at, event.label]);
      if (seen.has(key)) {continue;}
      seen.add(key);
      markers.push({
        kind: event.kind,
        at: new Date(at).toISOString(),
        label: event.label.slice(0, 80),
        ok: event.ok,
        ...(Number.isFinite(event.durationMs) && event.durationMs !== undefined && event.durationMs >= 0
          ? { durationMs: Math.min(event.durationMs, 24 * 60 * 60 * 1_000) }
          : {}),
      });
    }
  }
  return markers.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

function workflowReports(pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot): NonNullable<InflightPr["workflowReports"]> {
  if ((pr.ci?.stale === true) || (pr.state !== "open" && pr.state !== "merged")) {return [];}
  const expected = pr.state === "merged" ? pr.mergeCommitSha : pr.headSha;
  if (!hasText(expected) || (pr.state === "merged" && pr.baseBranch !== board.defaultBranch)) {return [];}
  const latest = new Map<number, WorkflowRun>();
  for (const run of pr.ci?.runs ?? []) {
    if (run.headSha.toLowerCase() !== expected.toLowerCase()) {continue;}
    if (pr.state === "merged" && (!hasText(pr.mergedAt) || Date.parse(run.createdAt) < Date.parse(pr.mergedAt))) {continue;}
    const old = latest.get(run.id);
    if (!old || old.attempt < run.attempt) {latest.set(run.id, run);}
  }
  return [...latest.values()].map((run) => ({
    key: JSON.stringify([board.repositoryId, run.workflowId, run.id, run.attempt, run.headSha]),
    label: run.name, status: run.status, conclusion: run.conclusion, url: run.url,
    kind: pr.state === "merged" ? "verify" : "checks",
  }));
}

function mapPullRequest(pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot): InflightPr {
  const unresolvedThreads = pr.reviewThreads.filter((thread) => !thread.isResolved && !thread.isOutdated).length;
  const checks = pr.state === "open" && !(pr.ci?.stale === true)
    ? (pr.ci?.checks ?? []).filter((check) => check.headSha.toLowerCase() === pr.headSha.toLowerCase())
    : [];
  const reports = workflowReports(pr, board);
  const checkFailureNames = [...new Set([...checks.filter((check) =>
    check.status === "completed" && ["failure", "timed_out", "startup_failure"].includes(check.conclusion ?? "")
  ).map((check) => check.name), ...reports.filter((run) => run.kind === "checks" && run.status === "completed" && ["failure", "timed_out", "startup_failure"].includes(run.conclusion ?? "")).map((run) => run.label)])];
  const checkPending = [...checks, ...reports.filter((run) => run.kind === "checks")].some((check) => ["queued", "pending", "waiting", "requested", "in_progress"].includes(check.status));
  const reviews = pr.reviewThreadsComplete ? "complete" : board.coverage.reviewThreads;
  const spans = ciSpans(pr, board);
  const readiness = readyEvidence(pr, board, spans);
  const queueCoverage =
    board.coverage.metadata === "complete" && board.coverage.timeline === "complete"
      ? "complete"
      : "partial";
  return {
    number: pr.number,
    title: pr.title,
    url: pr.url,
    branch: pr.headBranch,
    base: pr.baseBranch,
    state: pr.state,
    isDraft: pr.draft,
    createdAt: pr.createdAt,
    mergedAt: pr.mergedAt,
    additions: pr.additions ?? 0,
    deletions: pr.deletions ?? 0,
    changedFiles: pr.changedFiles ?? 0,
    stackParent: null,
    stackChildren: [],
    mergeState: pr.mergeState ?? "UNKNOWN",
    unresolvedThreads,
    reviewThreadsComplete: pr.reviewThreadsComplete,
    evidenceCoverage: {
      // Required-check applicability still needs policy evidence; never infer readiness from an observed green subset.
      checks: readiness.ready ? "complete" : pr.ci && (pr.ci.coverage !== "unavailable" || (pr.ci.checksCoverage && pr.ci.checksCoverage !== "unavailable")) ? "partial" : "unavailable",
      queue: queueCoverage,
      production: "unavailable",
      reviews,
      agents: localAgentCoverage(board, hasLocalAgentEvidence(board)),
    },
    checkFailureNames,
    checkPending,
    workflowReports: reports,
    deploymentReports: pr.state === "merged" && !(pr.ci?.stale === true)
      ? (pr.ci?.deployments?.items ?? []).filter((item) => item.sha.toLowerCase() === pr.mergeCommitSha?.toLowerCase())
        .map((item) => {
          const latest = item.coverage === "complete" ? item.statuses[0] : undefined;
          return { id: item.id, environment: item.environment, state: latest?.state ?? "unknown", at: latest?.createdAt ?? null };
        })
      : [],
    queue: pr.queue
      ? {
          position: pr.queue.position ?? 0,
          state: pr.queue.state,
          etaSeconds: pr.queue.estimatedTimeToMerge,
        }
      : null,
    spans,
    markers: [...mapMarker(pr), ...localMarkers(pr, board)].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)),
    sessionIds: [],
    needsYou: readiness.ready ? ["ready-to-merge"] : unresolvedThreads > 0 ? ["review-threads"] : [],
    local: localBranch(pr, board),
    shippedBy: null,
  };
}

/** A stack requires exact base commit, branch and destination repository evidence.
 * Branch-name equality alone is insufficient for forks or unrelated PRs.
 */
function projectStacks(board: RepositoryBoardSnapshot, rows: InflightPr[]): void {
  const candidates = new Map<string, RepositoryBoardPullRequest[]>();
  const key = (branch: string, sha: string) => JSON.stringify([branch, sha.toLowerCase()]);
  for (const pr of board.pullRequests) {
    if (pr.state !== "open" || pr.headRepositoryId !== board.repositoryId || !/^[a-f0-9]{40,64}$/i.test(pr.headSha)) {continue;}
    const id = key(pr.headBranch, pr.headSha);
    const entries = candidates.get(id) ?? [];
    entries.push(pr);
    candidates.set(id, entries);
  }
  const parents = new Map<number, number>();
  for (const pr of board.pullRequests) {
    if (pr.state !== "open" || !hasText(pr.baseSha) || pr.baseBranch === board.defaultBranch) {continue;}
    const matches = candidates.get(key(pr.baseBranch, pr.baseSha)) ?? [];
    if (matches.length === 1 && matches[0]!.number !== pr.number) {parents.set(pr.number, matches[0]!.number);}
  }
  // Drop all links whose ancestry reaches a cycle. The upstream renderer assumes a DAG.
  const invalid = new Set<number>();
  for (const start of parents.keys()) {
    const seen = new Set<number>();
    let current: number | undefined = start;
    while (current !== undefined) {
      if (seen.has(current) || invalid.has(current)) {
        for (const number of seen) {invalid.add(number);}
        break;
      }
      seen.add(current);
      current = parents.get(current);
    }
  }
  const byNumber = new Map(rows.map((row) => [row.number, row]));
  for (const [child, parent] of parents) {
    if (invalid.has(child)) {continue;}
    const childRow = byNumber.get(child);
    const parentRow = byNumber.get(parent);
    if (!childRow || !parentRow) {continue;}
    childRow.stackParent = parent;
    parentRow.stackChildren.push(child);
  }
  for (const row of rows) {row.stackChildren.sort((a, b) => a - b);}
}

/**
 * Bridges the currently available repository inventory into the original board model.
 * Missing workflow, production and agent evidence stays explicitly unavailable; no fake CI
 * spans, deployment times, agents or calibrated estimates are synthesized.
 */
export function projectRepositoryBoardToInflight(board: RepositoryBoardSnapshot): InflightSnapshot {
  const partial =
    Object.values(board.coverage).some((value) => value !== "complete") ||
    board.issues.length > 0;
  const prs = board.pullRequests.map((pr) => mapPullRequest(pr, board));
  projectStacks(board, prs);
  const sessions = projectLocalSessions(board, prs);
  const registry = projectProduction(board, prs);
  const history = comparableJobHistory(prs, Date.parse(board.generatedAt));
  for (const pr of prs) {for (const span of pr.spans) {
    if (!hasText(span.end)) span.jobHistory = historyForSpan(span, history);
  }}
  return {
    generatedAt: board.generatedAt,
    windowStart: board.windowStart,
    repo: `${board.repository.owner}/${board.repository.repo}`,
    prs,
    sessions,
    medians: { checks: 0, queue: 0, verify: 0, deploy: 0 },
    p90: { checks: 0, queue: 0, verify: 0, deploy: 0 },
    workflow: [],
    jobDurations: {},
    etaFactor: { checks: 1, queue: 1 },
    etaBand: { checks: 0, queue: 0 },
    sources: {
      githubAt: board.githubObservedAt ?? board.generatedAt,
      localAt: latestLocalObservationAt(board),
      githubError: partial ? "Some repository evidence is partial." : null,
    },
    accuracy: { live: null, checks: null },
    registry,
    evidenceCoverage: {
      checks: board.pullRequests.some((pr) => pr.ci !== undefined && pr.ci.coverage !== "unavailable") ? "partial" : "unavailable",
      queue: board.coverage.metadata === "complete" && board.coverage.timeline === "complete" ? "complete" : "partial",
      production: board.production && registry.live.length ? "partial" : "unavailable",
      reviews: board.coverage.reviewThreads,
      agents: localAgentCoverage(board, hasLocalAgentEvidence(board)),
    },
  };
}
