import { localAgentCommands } from "./repository-board-commands.js";
import type {
  RepositoryBoardPullRequest,
  RepositoryBoardSnapshot,
  RepositoryBoardWorktreeObservation,
} from "../models/repository-board.js";
import { hasText } from "./upstream/src/lib/text.js";
import type { Pr as InflightPr } from "./upstream/src/model.js";

function selectedWorktree(
  pr: RepositoryBoardPullRequest,
  board: RepositoryBoardSnapshot,
): RepositoryBoardWorktreeObservation | null {
  const worktrees = observedWorktrees(board);
  const branchMatches = worktrees.filter((candidate) => candidate.branch === pr.headBranch);
  const exactMatches = branchMatches.filter(
    (candidate) =>
      candidate.upstream?.ref === `origin/${pr.headBranch}` &&
      candidate.upstream.sha.toLowerCase() === pr.headSha.toLowerCase(),
  );
  const selected = board.localWorktree
    ? exactMatches.find((candidate) => candidate.worktreeId === board.localWorktree!.worktreeId)
    : undefined;
  return (
    selected ??
    (exactMatches.length === 1
      ? exactMatches[0]!
      : exactMatches.length === 0 && branchMatches.length === 1
        ? branchMatches[0]!
        : null)
  );
}

export function localBranch(
  pr: RepositoryBoardPullRequest,
  board: RepositoryBoardSnapshot,
): InflightPr["local"] {
  if (pr.state !== "open" || pr.headRepositoryId !== board.repositoryId) {
    return null;
  }
  const local = selectedWorktree(pr, board);
  if (!local) {
    return null;
  }
  const upstream = local.upstream;
  const trackingVerified =
    upstream !== null &&
    upstream.ref === `origin/${pr.headBranch}` &&
    upstream.sha.toLowerCase() === pr.headSha.toLowerCase();
  const baseVerified =
    !!local.defaultBase &&
    hasText(board.defaultBranch) &&
    pr.baseBranch === board.defaultBranch &&
    local.defaultBase.ref === `origin/${board.defaultBranch}` &&
    hasText(pr.baseSha) &&
    local.defaultBase.sha.toLowerCase() === pr.baseSha.toLowerCase();
  const preview = local.conflictPreview;
  const mergeChecked =
    baseVerified &&
    !!preview &&
    preview.headSha.toLowerCase() === local.headSha.toLowerCase() &&
    preview.baseSha.toLowerCase() === pr.baseSha.toLowerCase();
  return {
    worktree: local.label,
    unpushed: trackingVerified ? upstream.ahead : null,
    uncommitted: local.uncommitted,
    behindMaster: baseVerified ? local.defaultBase.behind : null,
    trackingVerified,
    submodulesExcluded: true,
    agentCommands: localAgentCommands(pr, board, local, trackingVerified),
    conflicts: mergeChecked ? [...new Set(preview.paths)] : [],
    mergeChecked,
  };
}

export function observedWorktrees(
  board: RepositoryBoardSnapshot,
): NonNullable<RepositoryBoardSnapshot["localWorktrees"]> {
  return board.localWorktrees !== undefined && board.localWorktrees.length > 0
    ? board.localWorktrees
    : board.localWorktree
      ? [board.localWorktree]
      : [];
}

export function hasLocalAgentEvidence(board: RepositoryBoardSnapshot): boolean {
  return (board.localSessions?.length ?? 0) > 0 || (board.localProcesses?.length ?? 0) > 0;
}

export function latestLocalObservationAt(board: RepositoryBoardSnapshot): string {
  const generated = Date.parse(board.generatedAt);
  const observations = [
    board.localWorktree?.observedAt,
    ...(board.localWorktrees ?? []).map((worktree) => worktree.observedAt),
    ...(board.localSessions ?? []).map((session) => session.observedAt),
    ...(board.localProcesses ?? []).map((process) => process.observedAt),
  ].filter(
    (value): value is string =>
      typeof value === "string" &&
      Number.isFinite(Date.parse(value)) &&
      Date.parse(value) <= generated + 5_000,
  );
  return observations.toSorted((a, b) => Date.parse(a) - Date.parse(b)).at(-1) ?? "";
}

export function localAgentCoverage(
  board: RepositoryBoardSnapshot,
  hasEvidence: boolean,
): "complete" | "partial" | "unavailable" {
  if (
    board.coverage.localSessions === "partial" ||
    board.coverage.localWorktrees === "partial" ||
    board.coverage.localProcesses === "partial"
  ) {
    return "partial";
  }
  if (
    board.coverage.localWorktrees === "complete" &&
    board.coverage.localProcesses === "complete" &&
    (board.coverage.localSessions === "complete" || board.coverage.localSessions === "unavailable")
  ) {
    return "complete";
  }
  // A complete transcript scan cannot establish the absence of a running process.
  if (
    hasEvidence ||
    (board.coverage.localWorktrees === "complete" && board.coverage.localSessions === "complete")
  ) {
    return "partial";
  }
  return "unavailable";
}
