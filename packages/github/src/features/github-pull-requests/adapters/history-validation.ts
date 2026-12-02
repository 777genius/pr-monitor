import type { Conclusion, WorkflowRun } from "@pr-monitor/core";
import type { GitHubHistoryRun, GitHubHistoryRunIdentity } from "./history-port.js";
import { InvalidResponse, integer, record, string, timestamp } from "./validation.js";
import { parseWorkflowJobs } from "./workflow-definition.js";

export function historyObject(value: unknown, keys: readonly string[]) {
  const row = record(value);
  if (Object.keys(row).some((key) => !keys.includes(key))) {
    throw new InvalidResponse();
  }
  return row;
}

export function historyArray(value: unknown, maximum: number): readonly unknown[] {
  if (!Array.isArray(value) || value.length > maximum) {
    throw new InvalidResponse();
  }
  return Array.from(value);
}

export function historyText(value: unknown, maximum = 512): string {
  const result = string(value, maximum);
  for (const character of result) {
    const code = character.charCodeAt(0);
    if (code < 32 || code === 127) {
      throw new InvalidResponse();
    }
  }
  return result;
}

export function historySha(value: unknown): string {
  const result = historyText(value, 64);
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(result)) {
    throw new InvalidResponse();
  }
  return result;
}

export function historyTime(value: unknown, end: number, start = 0): string {
  const result = timestamp(value);
  const at = Date.parse(result);
  if (at < start || at > end) {
    throw new InvalidResponse();
  }
  return result;
}

const identityKeys = [
  "id",
  "nodeId",
  "workflowId",
  "attempt",
  "repositoryId",
  "repositoryDatabaseId",
  "headRepositoryId",
  "headRepositoryDatabaseId",
  "headSha",
  "event",
  "headBranch",
  "createdAt",
  "definitionPath",
];

export function historyIdentity(
  value: unknown,
  repositoryId: string,
  end: number,
): GitHubHistoryRunIdentity {
  const row = record(value);
  if (row.repositoryId !== repositoryId) {
    throw new InvalidResponse();
  }
  return {
    id: integer(row.id),
    workflowId: integer(row.workflowId),
    attempt: integer(row.attempt),
    repositoryId,
    headRepositoryId: historyText(row.headRepositoryId),
    headSha: historySha(row.headSha),
    event: historyText(row.event, 128),
    headBranch: historyText(row.headBranch),
    createdAt: historyTime(row.createdAt, end),
    ...(row.nodeId !== undefined ? { nodeId: historyText(row.nodeId) } : {}),
    ...(row.repositoryDatabaseId !== undefined
      ? { repositoryDatabaseId: integer(row.repositoryDatabaseId) }
      : {}),
    ...(row.headRepositoryDatabaseId !== undefined
      ? { headRepositoryDatabaseId: integer(row.headRepositoryDatabaseId) }
      : {}),
    ...(row.definitionPath !== undefined
      ? { definitionPath: historyText(row.definitionPath, 2048) }
      : {}),
  };
}

export function pendingIdentity(value: unknown, repositoryId: string, end: number) {
  return historyIdentity(historyObject(value, identityKeys), repositoryId, end);
}

function terminalConclusion(value: unknown): Conclusion {
  switch (value) {
    case "success":
    case "failure":
    case "cancelled":
    case "timed_out":
    case "neutral":
    case "skipped":
    case "action_required":
    case "stale":
    case "startup_failure":
      return value;
    default:
      throw new InvalidResponse();
  }
}

function historyJob(value: unknown, start: number, end: number): GitHubHistoryRun["jobs"][number] {
  const row = historyObject(value, [
    "id",
    "name",
    "conclusion",
    "createdAt",
    "startedAt",
    "completedAt",
  ]);
  const conclusion = terminalConclusion(row.conclusion);
  const startedAt = row.startedAt === null ? null : historyTime(row.startedAt, end, start);
  const completedAt =
    row.completedAt === null
      ? null
      : historyTime(row.completedAt, end, startedAt === null ? start : Date.parse(startedAt));
  if (conclusion !== "skipped" && (startedAt === null || completedAt === null)) {
    throw new InvalidResponse();
  }
  return {
    id: integer(row.id),
    name: historyText(row.name),
    conclusion,
    createdAt: row.createdAt === null ? null : historyTime(row.createdAt, end),
    startedAt,
    completedAt,
  };
}

function definitionJobs(value: unknown): NonNullable<WorkflowRun["definition"]>["jobs"] {
  const rows = historyArray(value, 200).map((entry) => {
    const row = historyObject(entry, ["id", "label", "bases", "needs", "gated", "reusable"]);
    const id = historyText(row.id, 128);
    const label = historyText(row.label);
    const bases = historyArray(row.bases, 2).map((base) => historyText(base));
    const needs = historyArray(row.needs, 100).map((need) => historyText(need, 128));
    if (
      typeof row.gated !== "boolean" ||
      typeof row.reusable !== "boolean" ||
      JSON.stringify([...new Set([label, id])].toSorted()) !== JSON.stringify(bases.toSorted())
    ) {
      throw new InvalidResponse();
    }
    return {
      id,
      name: label,
      needs,
      ...(row.gated ? { if: true } : {}),
      ...(row.reusable ? { uses: "retained-definition" } : {}),
    };
  });
  if (new Set(rows.map((row) => row.id)).size !== rows.length) {
    throw new InvalidResponse();
  }
  return parseWorkflowJobs(
    JSON.stringify({ jobs: Object.fromEntries(rows.map(({ id, ...row }) => [id, row])) }),
  );
}

function definition(
  value: unknown,
  run: GitHubHistoryRunIdentity,
): NonNullable<WorkflowRun["definition"]> {
  const row = historyObject(value, ["commitSha", "blobSha", "path", "runBinding", "jobs"]);
  const commitSha = historySha(row.commitSha);
  const path = historyText(row.path, 256);
  if (
    !/^[.]github\/workflows\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,127}\.ya?ml$/.test(path) ||
    path !== run.definitionPath?.split("@")[0]
  ) {
    throw new InvalidResponse();
  }
  let runBinding: NonNullable<WorkflowRun["definition"]>["runBinding"];
  if (row.runBinding !== undefined) {
    if (run.event !== "pull_request") {
      throw new InvalidResponse();
    }
    const binding = historyObject(row.runBinding, [
      "runId",
      "runNodeId",
      "workflowId",
      "attempt",
      "repositoryId",
      "headSha",
      "event",
    ]);
    if (
      binding.runId !== run.id ||
      binding.runNodeId !== run.nodeId ||
      binding.workflowId !== run.workflowId ||
      binding.attempt !== run.attempt ||
      binding.repositoryId !== run.repositoryId ||
      binding.headSha !== run.headSha ||
      binding.event !== run.event ||
      run.nodeId === undefined
    ) {
      throw new InvalidResponse();
    }
    runBinding = {
      runId: run.id,
      runNodeId: run.nodeId,
      workflowId: run.workflowId,
      attempt: run.attempt,
      repositoryId: run.repositoryId,
      headSha: run.headSha,
      event: run.event,
    };
  } else if (run.event === "pull_request" || commitSha !== run.headSha) {
    throw new InvalidResponse();
  }
  return {
    commitSha,
    blobSha: historySha(row.blobSha),
    path,
    jobs: definitionJobs(row.jobs),
    ...(runBinding ? { runBinding } : {}),
  };
}

export function terminalRun(value: unknown, repositoryId: string, end: number): GitHubHistoryRun {
  const row = historyObject(value, [
    ...identityKeys,
    "name",
    "conclusion",
    "startedAt",
    "updatedAt",
    "jobs",
    "definition",
  ]);
  const identity = historyIdentity(row, repositoryId, end);
  const startedAt = historyTime(row.startedAt, end, Date.parse(identity.createdAt));
  const jobs = historyArray(row.jobs, 200).map((job) =>
    historyJob(job, Date.parse(startedAt), end),
  );
  if (
    !jobs.some((job) => job.conclusion !== "skipped") ||
    new Set(jobs.map((job) => job.id)).size !== jobs.length
  ) {
    throw new InvalidResponse();
  }
  return {
    ...identity,
    ...(row.name !== undefined ? { name: historyText(row.name) } : {}),
    conclusion: terminalConclusion(row.conclusion),
    startedAt,
    updatedAt: historyTime(row.updatedAt, end, Date.parse(identity.createdAt)),
    jobs,
    ...(row.definition !== undefined ? { definition: definition(row.definition, identity) } : {}),
  };
}

export function terminalEnd(run: GitHubHistoryRun): number {
  return Math.max(
    ...run.jobs
      .filter((job) => job.conclusion !== "skipped")
      .map((job) => Date.parse(job.completedAt!)),
  );
}
