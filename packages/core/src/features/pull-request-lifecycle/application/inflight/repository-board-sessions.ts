import type {
  RepositoryBoardPullRequest,
  RepositoryBoardSessionActivity,
  RepositoryBoardSnapshot,
  RepositoryBoardWorktreeObservation,
} from "../models/repository-board.js";
import { hasText } from "./upstream/src/lib/text.js";
import { observedWorktrees, localAgentCoverage } from "./repository-board-local.js";
import {
  branchActivity,
  clampIntervals,
  clampMessage,
  sessionBounds,
  sessionFolder,
} from "./repository-board-session-bounds.js";
import type { Snapshot as InflightSnapshot, Pr as InflightPr } from "./upstream/src/model.js";

type LinkedRow = { pr: RepositoryBoardPullRequest; row: InflightPr };

function linkedRows(
  source: RepositoryBoardSessionActivity,
  local: RepositoryBoardWorktreeObservation,
  board: RepositoryBoardSnapshot,
  rowsByNumber: Map<number, InflightPr>,
): LinkedRow[] {
  const branches = new Set([
    ...(hasText(source.branch) ? [source.branch] : []),
    ...Object.keys(source.branchActivity),
  ]);
  const explicitLinks = new Set(
    (source.linkedPullRequestNumbers ?? []).filter(
      (number) => Number.isSafeInteger(number) && number > 0,
    ),
  );
  const sameRepositoryOpen = board.pullRequests.filter(
    (pr) => pr.state === "open" && pr.headRepositoryId === board.repositoryId,
  );
  return sameRepositoryOpen.flatMap((pr) => {
    const explicitlyLinked = explicitLinks.has(pr.number);
    const sameBranch = sameRepositoryOpen.filter(
      (candidate) => candidate.headBranch === pr.headBranch,
    );
    const upstream = local.upstream;
    const exactHead = upstream
      ? sameBranch.filter(
          (candidate) =>
            upstream.ref === `origin/${candidate.headBranch}` &&
            upstream.sha.toLowerCase() === candidate.headSha.toLowerCase(),
        )
      : [];
    const branchLinked =
      branches.has(pr.headBranch) && exactHead.length === 1 && exactHead[0]?.number === pr.number;
    if (!explicitlyLinked && !branchLinked) {
      return [];
    }
    const row = rowsByNumber.get(pr.number);
    return row ? [{ pr, row }] : [];
  });
}

type SessionWindow = { start: number; now: number };

function projectSession(
  source: RepositoryBoardSessionActivity,
  local: RepositoryBoardWorktreeObservation,
  sourceKey: string,
  window: SessionWindow,
): InflightSnapshot["sessions"][number] | null {
  const activity = clampIntervals(source.activity, window.start, window.now);
  if (!activity.length) {
    return null;
  }
  const bounds = sessionBounds(source, activity, window.start, window.now);
  if (!bounds) {
    return null;
  }
  const recent = source.recent.slice(-6).flatMap((message) => {
    const projected = clampMessage(message, window.start, window.now);
    return projected ? [projected] : [];
  });
  return {
    id: sourceKey,
    tool: source.tool,
    title: source.title.trim().slice(0, 120) || "Local session",
    folder: sessionFolder(source.folder, local.label),
    branch: (source.branch?.trim().slice(0, 200) ?? "") || null,
    state: source.state,
    model: (source.model?.trim().slice(0, 120) ?? "") || null,
    ...bounds,
    activity,
    branchActivity: branchActivity(source, window.start, window.now),
    lastWords: clampMessage(source.lastWords, window.start, window.now),
    recent,
    activity_state: source.activityState,
    costUsd:
      Number.isFinite(source.costUsd) && source.costUsd !== null && source.costUsd >= 0
        ? Math.round(source.costUsd * 10_000) / 10_000
        : null,
    tokens:
      Number.isSafeInteger(source.tokens) && source.tokens !== null && source.tokens >= 0
        ? source.tokens
        : null,
    contextPct:
      Number.isFinite(source.contextPct) &&
      source.contextPct !== null &&
      source.contextPct >= 0 &&
      source.contextPct <= 100
        ? source.contextPct
        : null,
  };
}

export function projectLocalSessions(
  board: RepositoryBoardSnapshot,
  prs: InflightPr[],
): InflightSnapshot["sessions"] {
  const worktrees = observedWorktrees(board);
  if (!worktrees.length || !((board.localSessions?.length ?? 0) > 0)) {
    return [];
  }
  const now = Date.parse(board.generatedAt);
  const sessions: InflightSnapshot["sessions"] = [];
  const seen = new Set<string>();
  const rowsByNumber = new Map(prs.map((row) => [row.number, row]));
  for (const local of worktrees) {
    for (const source of (board.localSessions ?? []).slice(0, 12)) {
      const sourceKey = JSON.stringify([local.worktreeId, source.id]);
      const observedAt = Date.parse(source.observedAt);
      if (
        source.worktreeId !== local.worktreeId ||
        seen.has(sourceKey) ||
        !source.id ||
        !Number.isFinite(observedAt) ||
        observedAt > now + 5_000 ||
        now - observedAt > 2 * 60_000
      ) {
        continue;
      }
      const links = linkedRows(source, local, board, rowsByNumber);
      if (!links.length) {
        continue;
      }
      const start = Math.max(
        Date.parse(board.windowStart),
        Math.min(...links.map(({ pr }) => Date.parse(pr.createdAt))),
      );
      if (!Number.isFinite(start)) {
        continue;
      }
      const session = projectSession(source, local, sourceKey, { start, now });
      if (!session) {
        continue;
      }
      seen.add(sourceKey);
      sessions.push(session);
      for (const { row } of links) {
        if (!row.sessionIds.includes(sourceKey)) {
          row.sessionIds.push(sourceKey);
        }
        if (row.evidenceCoverage) {
          row.evidenceCoverage.agents = localAgentCoverage(board, true);
        }
      }
    }
  }
  return sessions;
}
