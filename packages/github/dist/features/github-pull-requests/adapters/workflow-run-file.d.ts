import type { WorkflowRun } from "@pr-monitor/core";
import type { Read } from "./request-client.js";
import type { GitHubGraphQLTransport } from "./transport.js";
type Definition = NonNullable<WorkflowRun["definition"]>;
interface DefinitionRead {
    prefix: string;
    runs: readonly WorkflowRun[];
    read: Read;
    graphql: GitHubGraphQLTransport | undefined;
    now: () => string;
    signal?: AbortSignal;
}
export declare const workflowRunKey: (run: WorkflowRun) => string;
/** GitHub's executed WorkflowRunFile supplies the PR merge-ref revision; a mutable branch never does. */
export declare function readPullRequestDefinitions(input: DefinitionRead): Promise<Map<string, Definition>>;
export {};
//# sourceMappingURL=workflow-run-file.d.ts.map