import type {
  RepositoryBoardPullRequest,
  RepositoryBoardSnapshot,
  WorkflowRun,
  SnapshotIssue,
} from "@pr-monitor/core";
import type { BoardCiRead } from "./board-ci-types.js";
import { mapRun } from "./mapping.js";
import { readPages, issueFor } from "./pagination.js";
import { expandWorkflows } from "./workflow-details.js";
import { readHistoricalDefinition } from "./workflow-definition.js";
import { InvalidResponse, hasText, hasNonzeroNumber } from "./validation.js";
import { readPullRequestDefinitions, workflowRunKey } from "./workflow-run-file.js";

interface RunTarget {
  pr: RepositoryBoardPullRequest;
  targetSha: string;
  board: RepositoryBoardSnapshot;
  mergeBuild: boolean;
  ambiguousHead: boolean;
}

function runMatches(run: WorkflowRun, target: RunTarget): boolean {
  const { pr, targetSha, board, mergeBuild, ambiguousHead } = target;
  if (run.repositoryId !== board.repositoryId) {
    return false;
  }
  if (mergeBuild) {
    return (
      run.event === "push" &&
      run.headBranch === board.defaultBranch &&
      run.headRepositoryId === board.repositoryId &&
      pr.mergedAt !== null &&
      Date.parse(run.createdAt) >= Date.parse(pr.mergedAt)
    );
  }
  if (
    run.event !== "pull_request" ||
    !hasText(pr.headRepositoryId) ||
    run.headRepositoryId !== pr.headRepositoryId ||
    (run.headBranch !== undefined && run.headBranch !== pr.headBranch)
  ) {
    return false;
  }
  if (hasNonzeroNumber(run.pullRequestNumbers?.length)) {
    return (
      hasNonzeroNumber(run.repositoryDatabaseId) &&
      hasNonzeroNumber(run.headRepositoryDatabaseId) &&
      run.pullRequestRefs?.some(
        (relation) =>
          relation.number === pr.number &&
          relation.headSha === targetSha.toLowerCase() &&
          relation.baseRepositoryDatabaseId === run.repositoryDatabaseId &&
          relation.headRepositoryDatabaseId === run.headRepositoryDatabaseId,
      ) === true
    );
  }
  // Missing relation is common for fork runs. Require exact repository/head,
  // branch corroboration and a complete inventory before using this fallback.
  return (
    !ambiguousHead &&
    board.coverage.openPullRequests === "complete" &&
    run.headBranch === pr.headBranch
  );
}

export async function workflowsForTarget(
  pr: RepositoryBoardPullRequest,
  targetSha: string,
  input: BoardCiRead,
) {
  const { request, board, prefix, reader: context } = input;
  const mergeBuild = pr.state === "merged";
  const ambiguousHead = board.pullRequests.some(
    (other) => other.number !== pr.number && other.headSha === pr.headSha,
  );
  const runs = await readPages(
    {
      section: "workflows",
      path: `${prefix}/actions/runs?head_sha=${targetSha}`,
      key: "workflow_runs",
      map: (value) => {
        const run = mapRun(value, request.repository);
        if (run.headSha !== targetSha.toLowerCase()) {
          throw new InvalidResponse();
        }
        return run;
      },
    },
    context,
  );
  const target = { pr, targetSha, board, mergeBuild, ambiguousHead };
  const applicable = runs.items.filter((run) => runMatches(run, target));
  const expanded = await expandWorkflows(
    { ...runs, items: applicable },
    {
      prefix,
      repository: request.repository,
      maxRuns: context.maxRuns,
      maxAttempts: context.maxAttempts,
    },
    context,
  );
  return { runs, applicable, expanded };
}

export async function definitionsForRuns(
  runs: readonly WorkflowRun[],
  mergeBuild: boolean,
  input: BoardCiRead,
) {
  const { prefix, request, reader: context } = input;
  const sourceIssues: SnapshotIssue[] = [];
  const definitions = new Map<string, NonNullable<WorkflowRun["definition"]>>();
  let pullRequestDefinitions = new Map<string, NonNullable<WorkflowRun["definition"]>>();
  if (!mergeBuild) {
    try {
      pullRequestDefinitions = await readPullRequestDefinitions({
        prefix,
        runs,
        read: context.read,
        graphql: input.definitionRead,
        now: context.now,
        ...(request.signal ? { signal: request.signal } : {}),
      });
    } catch (error) {
      sourceIssues.push(issueFor("workflows", error, request.signal));
    }
  }
  const attempted = new Set<string>();
  const enrichedRuns: WorkflowRun[] = [];
  for (const run of runs) {
    if (
      !mergeBuild ||
      (run.event !== "push" && run.event !== "merge_group") ||
      !hasText(run.definitionPath)
    ) {
      const definition = pullRequestDefinitions.get(workflowRunKey(run));
      enrichedRuns.push(definition ? { ...run, definition } : run);
      continue;
    }
    const definitionKey = JSON.stringify([run.headSha, run.definitionPath]);
    if (!attempted.has(definitionKey) && attempted.size < 2) {
      attempted.add(definitionKey);
      try {
        const definition = await readHistoricalDefinition(prefix, run, context.read);
        if (definition) {
          definitions.set(definitionKey, definition);
        }
      } catch (error) {
        sourceIssues.push(issueFor("workflows", error, request.signal));
      }
    }
    const definition = definitions.get(definitionKey);
    enrichedRuns.push(definition ? { ...run, definition } : run);
  }
  return { runs: enrichedRuns, issues: sourceIssues };
}
