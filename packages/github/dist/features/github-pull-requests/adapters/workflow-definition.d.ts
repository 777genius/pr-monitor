import type { WorkflowRun } from "@pr-monitor/core";
import type { Read } from "./request-client.js";
type Definition = NonNullable<WorkflowRun["definition"]>;
/** Parse declaration data without evaluating expressions, aliases or reusable workflows. */
export declare function parseWorkflowJobs(source: string): Definition["jobs"];
/** A push uses the workflow at its immutable head. PR merge-ref and merge-group
 * definitions need stronger provenance, so are not read from the branch tip.
 */
export declare function readPushDefinition(prefix: string, run: WorkflowRun, read: Read): Promise<Definition | undefined>;
/** Merge-group head is the observed merge commit. Never use an unverified PR-head file as the merge-ref definition. */
export declare function readHistoricalDefinition(prefix: string, run: WorkflowRun, read: Read): Promise<Definition | undefined>;
export declare function readDefinitionAtCommit(prefix: string, path: string, revision: string, read: Read): Promise<Definition>;
export {};
//# sourceMappingURL=workflow-definition.d.ts.map