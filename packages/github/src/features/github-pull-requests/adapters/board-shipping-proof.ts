import type {
  RepositoryBoardShippingRun,
  RepositoryBoardSnapshot,
  WorkflowRun,
} from "@pr-monitor/core";
import { graphqlRoot } from "./board-values.js";
import { rejectHttp, SourceFailure } from "./errors.js";
import { assertRepositoryIdentity } from "./repository-binding.js";
import { proveShippingJobs, type ShippingJob } from "./board-shipping-jobs.js";
import type { SourceItems } from "./pagination.js";
import type { GitHubGraphQLTransport } from "./transport.js";
import { array, boolean, InvalidResponse, record, sha, string, timestamp } from "./validation.js";

export interface ShippingCandidate {
  readonly run: WorkflowRun;
  readonly jobs: SourceItems<ShippingJob>;
}

function verifyRun(
  node: Record<string, unknown>,
  run: WorkflowRun,
  board: RepositoryBoardSnapshot,
) {
  const suite = record(node.checkSuite);
  const repository = record(suite.repository);
  assertRepositoryIdentity(repository.id, board.repositoryId);
  const fullName = `${board.repository.owner}/${board.repository.repo}`.toLowerCase();
  const url = `https://github.com/${fullName}/actions/runs/${run.id}`;
  if (
    node.id !== run.nodeId ||
    ![url, `${url}/attempts/${run.attempt}`].includes(string(node.url).toLowerCase()) ||
    node.runAttempt !== run.attempt ||
    node.event !== "push" ||
    record(node.workflow).databaseId !== run.workflowId ||
    timestamp(node.createdAt) !== run.createdAt ||
    string(repository.nameWithOwner).toLowerCase() !== fullName ||
    record(repository.defaultBranchRef).name !== board.defaultBranch ||
    record(suite.branch).name !== board.defaultBranch ||
    sha(record(suite.commit).oid) !== run.headSha ||
    string(suite.status).toLowerCase() !== run.status ||
    (suite.conclusion === null ? null : string(suite.conclusion).toLowerCase()) !== run.conclusion
  ) {
    throw new InvalidResponse();
  }
  return suite;
}

function commitHistory(
  value: unknown,
  run: WorkflowRun,
): RepositoryBoardShippingRun["commitHistory"] {
  const commit = record(value);
  assertRepositoryIdentity(record(commit.repository).id, run.repositoryId);
  const history = record(commit.history);
  const nodes = array(history.nodes);
  if (nodes.length === 0 || nodes.length > 100) {
    throw new InvalidResponse();
  }
  const commits = nodes.map((node) => {
    const item = record(node);
    assertRepositoryIdentity(record(item.repository).id, run.repositoryId);
    return sha(item.oid);
  });
  if (!commits.includes(run.headSha) || new Set(commits).size !== commits.length) {
    throw new InvalidResponse();
  }
  return {
    repositoryId: run.repositoryId!,
    headSha: run.headSha,
    commits,
    coverage: boolean(record(history.pageInfo).hasNextPage) ? "partial" : "complete",
  };
}

/** One bounded document ties run, repository, immutable ancestry and exact attempt-job identities together. */
export async function readShippingProof(input: {
  board: RepositoryBoardSnapshot;
  candidates: readonly ShippingCandidate[];
  graphql: GitHubGraphQLTransport;
  includeDeployments: boolean;
  now: () => string;
  signal?: AbortSignal;
}): Promise<RepositoryBoardShippingRun[]> {
  const response = await input.graphql({
    operation: "repository-board-shipping",
    variables: {
      ids: input.candidates.map(({ run }) => run.nodeId),
      includeDeployments: input.includeDeployments,
    },
    ...(input.signal ? { signal: input.signal } : {}),
  });
  if (response.status !== 200) {
    rejectHttp(response, timestamp(input.now()));
  }
  const root = graphqlRoot(response.body);
  if (root.hasErrors) {
    throw new SourceFailure({
      kind: "unknown",
      message: "Shipping relationships are unavailable.",
      retryAt: null,
    });
  }
  const nodes = array(root.data.nodes);
  if (nodes.length !== input.candidates.length || nodes.length > 4) {
    throw new InvalidResponse();
  }
  const result: RepositoryBoardShippingRun[] = [];
  const seen = new Set<string>();
  const observedAt = timestamp(input.now());
  for (const value of nodes) {
    if (value === null) {
      continue;
    }
    const node = record(value);
    const candidate = input.candidates.find(({ run }) => run.nodeId === node.id);
    if (!candidate || seen.has(string(node.id))) {
      throw new InvalidResponse();
    }
    seen.add(string(node.id));
    const suite = verifyRun(node, candidate.run, input.board);
    const jobs = proveShippingJobs(suite.checkRuns, candidate.jobs, candidate.run, {
      includeDeployments: input.includeDeployments,
      observedAt,
    });
    result.push({
      run: { ...candidate.run, jobs: jobs.jobs, jobsCoverage: jobs.coverage },
      commitHistory: commitHistory(suite.commit, candidate.run),
      deployments: jobs.deployments,
    });
  }
  return result;
}
