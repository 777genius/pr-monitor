import type {
  RepositoryBoardPullRequest,
  RepositoryBoardSnapshot,
  RepositoryBoardSessionActivity,
} from "../models/repository-board.js";
import { observedWorktrees } from "./repository-board-local.js";
import type { Marker as InflightMarker } from "./upstream/src/model.js";

function markerSessions(
  pr: RepositoryBoardPullRequest,
  board: RepositoryBoardSnapshot,
  wall: number,
): readonly RepositoryBoardSessionActivity[] {
  const worktrees = observedWorktrees(board);
  const registeredWorktrees = new Set(worktrees.map((local) => local.worktreeId));
  return (board.localSessions ?? []).filter((session) => {
    const observedAt = Date.parse(session.observedAt);
    if (
      !registeredWorktrees.has(session.worktreeId) ||
      !Number.isFinite(observedAt) ||
      observedAt > wall + 5_000 ||
      wall - observedAt > 2 * 60_000
    ) {
      return false;
    }
    const explicitlyLinked = session.linkedPullRequestNumbers?.includes(pr.number) === true;
    const sameBranch = board.pullRequests.filter(
      (candidate) =>
        candidate.state === "open" &&
        candidate.headRepositoryId === board.repositoryId &&
        candidate.headBranch === pr.headBranch,
    );
    const exactHead = sameBranch.filter((candidate) =>
      worktrees.some(
        (local) =>
          local.worktreeId === session.worktreeId &&
          local.upstream?.ref === `origin/${candidate.headBranch}` &&
          local.upstream.sha.toLowerCase() === candidate.headSha.toLowerCase(),
      ),
    );
    const branchLinked =
      exactHead.length === 1 &&
      exactHead[0]?.number === pr.number &&
      (session.branch === pr.headBranch || Object.hasOwn(session.branchActivity, pr.headBranch));
    return explicitlyLinked || branchLinked;
  });
}

export function localMarkers(
  pr: RepositoryBoardPullRequest,
  board: RepositoryBoardSnapshot,
): InflightMarker[] {
  if (pr.state !== "open" || pr.headRepositoryId !== board.repositoryId) {
    return [];
  }
  const wall = Date.parse(board.generatedAt);
  const createdAt = Date.parse(pr.createdAt);
  const windowStart = Date.parse(board.windowStart);
  const start = Math.max(createdAt, windowStart);
  if (
    !Number.isFinite(wall) ||
    !Number.isFinite(createdAt) ||
    !Number.isFinite(windowStart) ||
    !Number.isFinite(start)
  ) {
    return [];
  }
  const sessions = markerSessions(pr, board, wall);
  const allowedWorktrees = new Set(sessions.map((session) => session.worktreeId));
  if (!allowedWorktrees.size) {
    return [];
  }
  const markers: InflightMarker[] = [];
  const seen = new Set<string>();
  for (const session of sessions) {
    if (!allowedWorktrees.has(session.worktreeId)) {
      continue;
    }
    for (const event of session.events ?? []) {
      const at = Date.parse(event.at);
      if (event.branch !== pr.headBranch || !Number.isFinite(at) || at < start || at > wall) {
        continue;
      }
      const key = JSON.stringify([session.worktreeId, event.kind, event.at, event.label]);
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      markers.push({
        kind: event.kind,
        at: new Date(at).toISOString(),
        label: event.label.slice(0, 80),
        ok: event.ok,
        ...(Number.isFinite(event.durationMs) &&
        event.durationMs !== undefined &&
        event.durationMs >= 0
          ? { durationMs: Math.min(event.durationMs, 24 * 60 * 60 * 1_000) }
          : {}),
      });
    }
  }
  return markers.toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
