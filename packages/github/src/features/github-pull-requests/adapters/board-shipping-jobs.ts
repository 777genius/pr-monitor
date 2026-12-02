import type { RepositoryBoardShippingDeployment, WorkflowJob, WorkflowRun } from "@pr-monitor/core";
import { mapJob } from "./mapping.js";
import { readPages, type ReadContext, type SourceItems } from "./pagination.js";
import { assertRepositoryIdentity } from "./repository-binding.js";
import {
  array,
  integer,
  InvalidResponse,
  optionalTimestamp,
  record,
  sha,
  string,
} from "./validation.js";

export interface ShippingJob {
  readonly nodeId: string;
  readonly job: WorkflowJob;
}

export function readShippingJobs(prefix: string, run: WorkflowRun, context: ReadContext) {
  return readPages<ShippingJob>(
    {
      section: "jobs",
      path: `${prefix}/actions/runs/${run.id}/attempts/${run.attempt}/jobs`,
      key: "jobs",
      map: (value) => {
        const raw = record(value);
        if (
          integer(raw.run_id) !== run.id ||
          integer(raw.run_attempt) !== run.attempt ||
          sha(raw.head_sha) !== run.headSha
        ) {
          throw new InvalidResponse();
        }
        return { nodeId: string(raw.node_id, 512), job: mapJob(value) };
      },
    },
    { ...context, maxPages: 1 },
  );
}

function matchesCheck(raw: Record<string, unknown>, item: ShippingJob): boolean {
  const job = item.job;
  return (
    raw.id === item.nodeId &&
    raw.name === job.name &&
    optionalTimestamp(raw.startedAt) === job.startedAt &&
    optionalTimestamp(raw.completedAt) === job.completedAt &&
    string(raw.status).toLowerCase() === job.status &&
    (raw.conclusion === null ? null : string(raw.conclusion).toLowerCase()) === job.conclusion
  );
}

function deploymentFor(
  value: unknown,
  jobId: number,
  run: WorkflowRun,
): RepositoryBoardShippingDeployment | null {
  if (value === undefined || value === null) {
    return null;
  }
  const source = record(value);
  assertRepositoryIdentity(record(source.repository).id, run.repositoryId);
  if (sha(source.commitOid) !== run.headSha || typeof source.environment !== "string") {
    return null;
  }
  const status = source.latestStatus === null ? null : record(source.latestStatus);
  return {
    id: string(source.id, 512),
    jobId,
    repositoryId: run.repositoryId!,
    sha: run.headSha,
    environment: string(source.environment, 256),
    state: status ? string(status.state, 32).toLowerCase() : "unknown",
    observedAt: status ? optionalTimestamp(status.createdAt) : null,
  };
}

/** The specific-attempt REST job must be the very check node nested under this verified run. */
export function proveShippingJobs(
  value: unknown,
  source: SourceItems<ShippingJob>,
  run: WorkflowRun,
  includeDeployments: boolean,
) {
  const connection = record(value);
  const nodes = array(connection.nodes);
  if (nodes.length > 100) {
    throw new InvalidResponse();
  }
  const checks = new Map<string, Record<string, unknown>>();
  for (const node of nodes) {
    if (node === null) {
      continue;
    }
    const check = record(node);
    assertRepositoryIdentity(record(check.repository).id, run.repositoryId);
    const id = string(check.id, 512);
    if (checks.has(id)) {
      throw new InvalidResponse();
    }
    checks.set(id, check);
  }
  const jobs: WorkflowJob[] = [];
  const deployments: RepositoryBoardShippingDeployment[] = [];
  for (const item of source.items) {
    const check = checks.get(item.nodeId);
    if (!check || !matchesCheck(check, item)) {
      continue;
    }
    jobs.push(item.job);
    const deployment = includeDeployments
      ? deploymentFor(check.deployment, item.job.id, run)
      : null;
    if (deployment) {
      deployments.push(deployment);
    }
  }
  return {
    jobs,
    deployments,
    coverage:
      source.coverage === "complete" && jobs.length === source.items.length
        ? ("complete" as const)
        : ("partial" as const),
  };
}
