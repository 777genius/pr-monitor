import type {
  RepositoryBoardPullRequest,
  RepositoryBoardSnapshot,
  RepositoryBoardWorktreeObservation,
} from "../models/repository-board.js";

export function localAgentCommands(
  pr: RepositoryBoardPullRequest,
  board: RepositoryBoardSnapshot,
  local: RepositoryBoardWorktreeObservation,
  trackingVerified: boolean,
): Array<{ command: string; startedAt: string }> {
  if (!trackingVerified) {
    return [];
  }
  const now = Date.parse(board.generatedAt);
  const start = Date.parse(pr.createdAt);
  const transcript = (board.localSessions ?? [])
    .filter(
      (session) =>
        session.worktreeId === local.worktreeId &&
        session.state === "running" &&
        Number.isFinite(Date.parse(session.observedAt)) &&
        Date.parse(session.observedAt) <= now + 5_000 &&
        now - Date.parse(session.observedAt) <= 2 * 60_000,
    )
    .flatMap((session) => session.commands ?? [])
    .filter(
      (command) =>
        command.branch === pr.headBranch &&
        Number.isFinite(Date.parse(command.startedAt)) &&
        Date.parse(command.startedAt) >= start &&
        Date.parse(command.startedAt) <= now,
    )
    .map((command) => ({ command: command.command.slice(0, 80), startedAt: command.startedAt }));
  const processes = (board.localProcesses ?? [])
    .filter(
      (process) =>
        process.worktreeId === local.worktreeId &&
        process.branch === pr.headBranch &&
        Number.isSafeInteger(process.pid) &&
        process.pid > 0 &&
        Number.isFinite(Date.parse(process.observedAt)) &&
        Date.parse(process.observedAt) <= now + 5_000 &&
        now - Date.parse(process.observedAt) <= 2 * 60_000 &&
        Number.isFinite(Date.parse(process.startedAt)) &&
        Date.parse(process.startedAt) <= now &&
        process.command.trim().length > 0,
    )
    .map((process) => ({
      command: `${process.tool}: ${process.command}`.slice(0, 80),
      startedAt: process.startedAt,
    }));
  const unique = new Map<string, { command: string; startedAt: string }>();
  for (const command of [...transcript, ...processes]) {
    const key = JSON.stringify([command.command, command.startedAt]);
    if (!unique.has(key)) {
      unique.set(key, command);
    }
  }
  return [...unique.values()].slice(0, 10);
}
