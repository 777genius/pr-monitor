import type { RepositoryBoardShippingDeployment, WorkflowJob, WorkflowRun } from "@pr-monitor/core";
import { mapJob } from "./mapping.js";
import { readPages, type ReadContext, type SourceItems } from "./pagination.js";
import { assertRepositoryIdentity } from "./repository-binding.js";
import {
  array,
  boolean,
  integer,
  InvalidResponse,
  optionalTimestamp,
  record,
  sha,
  string,
  timestamp,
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

function deploymentHistory(
  value: unknown,
  job: WorkflowJob,
  observedAt: string,
): NonNullable<RepositoryBoardShippingDeployment["statusHistory"]> {
  if (value === undefined || value === null) {
    return { coverage: "unavailable", items: [] };
  }
  try {
    const connection = record(value);
    const nodes = array(connection.nodes);
    if (nodes.length > 20) {
      throw new InvalidResponse();
    }
    const items = nodes.flatMap((node) => {
      if (node === null) {
        return [];
      }
      const status = record(node);
      return [
        {
          id: string(status.id, 512),
          state: string(status.state, 32).toLowerCase(),
          environment: status.environment === null ? null : string(status.environment, 256),
          createdAt: timestamp(status.createdAt),
        },
      ];
    });
    if (new Set(items.map((item) => item.id)).size !== items.length) {
      throw new InvalidResponse();
    }
    // GitHub deletes previous statuses after 90 days even when pagination is exhausted.
    const jobStart = Date.parse(job.startedAt ?? "");
    const retainedFrom = Date.parse(observedAt) - 90 * 24 * 60 * 60 * 1000;
    return {
      items,
      coverage:
        boolean(record(connection.pageInfo).hasNextPage) ||
        items.length !== nodes.length ||
        !Number.isFinite(jobStart) ||
        jobStart < retainedFrom
          ? "partial"
          : "complete",
    };
  } catch (error) {
    if (!(error instanceof InvalidResponse)) {
      throw error;
    }
    return { coverage: "unavailable", items: [] };
  }
}

function deploymentFor(
  value: unknown,
  job: WorkflowJob,
  run: WorkflowRun,
  observedAt: string,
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
  const state = status ? string(status.state, 32).toLowerCase() : "unknown";
  return {
    id: string(source.id, 512),
    jobId: job.id,
    repositoryId: run.repositoryId!,
    sha: run.headSha,
    environment: string(source.environment, 256),
    state,
    observedAt: status ? optionalTimestamp(status.createdAt) : null,
    ...(state === "inactive"
      ? { statusHistory: deploymentHistory(source.statuses, job, observedAt) }
      : {}),
  };
}

/** The specific-attempt REST job must be the very check node nested under this verified run. */
export function proveShippingJobs(
  value: unknown,
  source: SourceItems<ShippingJob>,
  run: WorkflowRun,
  options: { readonly includeDeployments: boolean; readonly observedAt: string },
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
    const deployment = options.includeDeployments
      ? deploymentFor(check.deployment, item.job, run, options.observedAt)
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
