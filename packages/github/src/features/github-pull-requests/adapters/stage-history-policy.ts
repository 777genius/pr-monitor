import type { RepositoryBoardStageHistoryPolicy } from "@pr-monitor/core";
import { InvalidResponse, array, integer, record, string } from "./validation.js";

export function historyPolicy(value: unknown): RepositoryBoardStageHistoryPolicy {
  const deployment = record(value).deployment;
  if (deployment === undefined) {
    return {};
  }
  const configured = record(deployment);
  const workflowId = integer(configured.workflowId);
  const jobNames = array(configured.jobNames).map((name) => string(name, 512));
  if (
    jobNames.length === 0 ||
    jobNames.length > 25 ||
    jobNames.some((name) => name.trim().length === 0)
  ) {
    throw new InvalidResponse();
  }
  return {
    deployment: {
      workflowId,
      jobNames: [...new Set(jobNames)].toSorted((a, b) => a.localeCompare(b)),
    },
  };
}
