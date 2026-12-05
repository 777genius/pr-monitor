import type { WorkflowRun } from "@pr-monitor/core";
import { graphqlRoot } from "./board-values.js";
import { rejectHttp, SourceFailure } from "./errors.js";
import type { Read } from "./request-client.js";
import type { GitHubGraphQLTransport } from "./transport.js";
import { array, hasText, InvalidResponse, record, sha, string, timestamp } from "./validation.js";
import { readDefinitionAtCommit } from "./workflow-definition.js";

type Definition = NonNullable<WorkflowRun["definition"]>;
type Candidate = WorkflowRun & {
  nodeId: string;
  repositoryId: string;
  definitionPath: string;
  event: "pull_request";
};
interface DefinitionRead {
  prefix: string;
  runs: readonly WorkflowRun[];
  read: Read;
  graphql: GitHubGraphQLTransport | undefined;
  now: () => string;
  signal?: AbortSignal;
}

export const workflowRunKey = (run: WorkflowRun): string => JSON.stringify([run.id, run.attempt]);

function candidates(runs: readonly WorkflowRun[]): Candidate[] {
  const selected = new Map<string, Candidate>();
  for (const run of runs.toSorted((a, b) => b.attempt - a.attempt)) {
    // Workflow.databaseId is GraphQL Int; run identity uses its node and URL instead.
    if (
      run.event === "pull_request" &&
      run.workflowId <= 2_147_483_647 &&
      hasText(run.nodeId) &&
      hasText(run.repositoryId) &&
      hasText(run.definitionPath) &&
      !selected.has(run.nodeId)
    ) {
      selected.set(run.nodeId, {
        ...run,
        nodeId: run.nodeId,
        repositoryId: run.repositoryId,
        definitionPath: run.definitionPath,
        event: run.event,
      });
    }
  }
  return [...selected.values()].slice(0, 2);
}

function matchesRunUrl(value: unknown, run: Candidate, repository: string): boolean {
  const expected = `https://github.com/${repository}/actions/runs/${run.id}`.toLowerCase();
  return (
    typeof value === "string" &&
    (value.toLowerCase() === expected ||
      value.toLowerCase() === `${expected}/attempts/${run.attempt}`)
  );
}

function verifyRun(node: Record<string, unknown>, run: Candidate, repository: string): void {
  const suite = record(node.checkSuite);
  const source = record(suite.repository);
  if (
    node.id !== run.nodeId ||
    !matchesRunUrl(node.url, run, repository) ||
    node.runAttempt !== run.attempt ||
    node.event !== run.event ||
    Date.parse(timestamp(node.createdAt)) !== Date.parse(run.createdAt) ||
    record(node.workflow).databaseId !== run.workflowId ||
    sha(record(suite.commit).oid) !== run.headSha ||
    source.id !== run.repositoryId ||
    string(source.nameWithOwner).toLowerCase() !== repository.toLowerCase()
  ) {
    throw new InvalidResponse();
  }
}

function fileRevision(file: Record<string, unknown>, run: Candidate, repository: string) {
  const parent = record(file.run);
  if (
    parent.id !== run.nodeId ||
    !matchesRunUrl(parent.url, run, repository) ||
    parent.runAttempt !== run.attempt
  ) {
    throw new InvalidResponse();
  }
  if (file.viewerCanReadRepository !== true || typeof file.repositoryFileUrl !== "string") {
    return null;
  }
  const matched =
    /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([a-f0-9]{40}|[a-f0-9]{64})\/(\.github\/workflows\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,127}\.ya?ml)$/i.exec(
      file.repositoryFileUrl,
    );
  const path = run.definitionPath.split("@")[0]!;
  if (
    !matched ||
    `${matched[1]}/${matched[2]}`.toLowerCase() !== repository.toLowerCase() ||
    typeof file.repositoryName !== "string" ||
    file.repositoryName.replace(/^\//, "").toLowerCase() !== repository.toLowerCase() ||
    file.path !== path ||
    matched[4] !== path
  ) {
    return null;
  }
  return { path, commitSha: sha(matched[3]) };
}

async function verifiedDefinition(
  input: DefinitionRead,
  node: Record<string, unknown>,
  run: Candidate,
): Promise<Definition | undefined> {
  const repository = input.prefix.slice("/repos/".length);
  verifyRun(node, run, repository);
  if (node.file === null) {
    return undefined;
  }
  const revision = fileRevision(record(node.file), run, repository);
  if (!revision) {
    return undefined;
  }
  const definition = await readDefinitionAtCommit(
    input.prefix,
    revision.path,
    revision.commitSha,
    input.read,
  );
  return {
    ...definition,
    runBinding: {
      runId: run.id,
      runNodeId: run.nodeId,
      workflowId: run.workflowId,
      attempt: run.attempt,
      repositoryId: run.repositoryId,
      headSha: run.headSha,
      event: run.event,
    },
  };
}

/** GitHub's executed WorkflowRunFile supplies the PR merge-ref revision; a mutable branch never does. */
export async function readPullRequestDefinitions(
  input: DefinitionRead,
): Promise<Map<string, Definition>> {
  const selected = candidates(input.runs);
  const definitions = new Map<string, Definition>();
  if (!input.graphql || selected.length === 0) {
    return definitions;
  }
  const response = await input.graphql({
    operation: "repository-board-workflow-files",
    variables: { ids: selected.map((run) => run.nodeId) },
    ...(input.signal ? { signal: input.signal } : {}),
  });
  if (response.status !== 200) {
    rejectHttp(response, timestamp(input.now()));
  }
  const root = graphqlRoot(response.body);
  if (root.hasErrors) {
    throw new SourceFailure({
      kind: "unknown",
      message: "The executed workflow file is unavailable.",
      retryAt: null,
    });
  }
  const nodes = array(root.data.nodes);
  if (nodes.length !== selected.length) {
    throw new InvalidResponse();
  }
  const seen = new Set<string>();
  for (const value of nodes) {
    if (value === null) {
      continue;
    }
    const node = record(value);
    const run = selected.find((candidate) => candidate.nodeId === node.id);
    if (!run || seen.has(run.nodeId)) {
      throw new InvalidResponse();
    }
    seen.add(run.nodeId);
    const definition = await verifiedDefinition(input, node, run);
    if (definition) {
      definitions.set(workflowRunKey(run), definition);
    }
  }
  return definitions;
}
