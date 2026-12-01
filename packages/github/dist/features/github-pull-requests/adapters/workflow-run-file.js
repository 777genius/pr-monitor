import { graphqlRoot } from "./board-values.js";
import { rejectHttp, SourceFailure } from "./errors.js";
import { array, hasText, InvalidResponse, record, sha, string, timestamp } from "./validation.js";
import { readDefinitionAtCommit } from "./workflow-definition.js";
export const workflowRunKey = (run) => JSON.stringify([run.id, run.attempt]);
function candidates(runs) {
    const selected = new Map();
    for (const run of runs.toSorted((a, b) => b.attempt - a.attempt)) {
        // Workflow.databaseId is GraphQL Int; run identity uses its node and URL instead.
        if (run.event === "pull_request" &&
            run.workflowId <= 2_147_483_647 &&
            hasText(run.nodeId) &&
            hasText(run.repositoryId) &&
            hasText(run.definitionPath) &&
            !selected.has(run.nodeId)) {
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
function matchesRunUrl(value, run, repository) {
    const expected = `https://github.com/${repository}/actions/runs/${run.id}`.toLowerCase();
    return (typeof value === "string" &&
        (value.toLowerCase() === expected ||
            value.toLowerCase() === `${expected}/attempts/${run.attempt}`));
}
function verifyRun(node, run, repository) {
    const suite = record(node.checkSuite);
    const source = record(suite.repository);
    if (node.id !== run.nodeId ||
        !matchesRunUrl(node.url, run, repository) ||
        node.runAttempt !== run.attempt ||
        node.event !== run.event ||
        Date.parse(timestamp(node.createdAt)) !== Date.parse(run.createdAt) ||
        record(node.workflow).databaseId !== run.workflowId ||
        sha(record(suite.commit).oid) !== run.headSha ||
        source.id !== run.repositoryId ||
        string(source.nameWithOwner).toLowerCase() !== repository.toLowerCase()) {
        throw new InvalidResponse();
    }
}
function fileRevision(file, run, repository) {
    const parent = record(file.run);
    if (parent.id !== run.nodeId ||
        !matchesRunUrl(parent.url, run, repository) ||
        parent.runAttempt !== run.attempt) {
        throw new InvalidResponse();
    }
    if (file.viewerCanReadRepository !== true || typeof file.repositoryFileUrl !== "string") {
        return null;
    }
    const matched = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([a-f0-9]{40}|[a-f0-9]{64})\/(\.github\/workflows\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,127}\.ya?ml)$/i.exec(file.repositoryFileUrl);
    const path = run.definitionPath.split("@")[0];
    if (!matched ||
        `${matched[1]}/${matched[2]}`.toLowerCase() !== repository.toLowerCase() ||
        typeof file.repositoryName !== "string" ||
        file.repositoryName.replace(/^\//, "").toLowerCase() !== repository.toLowerCase() ||
        file.path !== path ||
        matched[4] !== path) {
        return null;
    }
    return { path, commitSha: sha(matched[3]) };
}
async function verifiedDefinition(input, node, run) {
    const repository = input.prefix.slice("/repos/".length);
    verifyRun(node, run, repository);
    if (node.file === null) {
        return undefined;
    }
    const revision = fileRevision(record(node.file), run, repository);
    if (!revision) {
        return undefined;
    }
    const definition = await readDefinitionAtCommit(input.prefix, revision.path, revision.commitSha, input.read);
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
export async function readPullRequestDefinitions(input) {
    const selected = candidates(input.runs);
    const definitions = new Map();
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
    const seen = new Set();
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
//# sourceMappingURL=workflow-run-file.js.map