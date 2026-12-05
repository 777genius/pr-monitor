import { hasText, InvalidResponse, record, sha } from "./validation.js";
import type { WorkflowRun } from "@pr-monitor/core";
import { parseDocument } from "yaml";
import type { Read } from "./request-client.js";

type Definition = NonNullable<WorkflowRun["definition"]>;
type Job = Definition["jobs"][number];
const workflowPath = /^[.]github\/workflows\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,127}\.ya?ml$/;
const maxBytes = 256 * 1024;

function boundedTree(root: unknown): void {
  const pending: Array<{ value: unknown; depth: number }> = [{ value: root, depth: 0 }];
  let count = 0;
  while (pending.length) {
    const { value, depth } = pending.pop()!;
    if (++count > 20_000 || depth > 32) {
      throw new InvalidResponse();
    }
    if (value !== null && typeof value === "object") {
      for (const child of Object.values(value)) {
        pending.push({ value: child, depth: depth + 1 });
      }
    }
  }
}

/** Parse declaration data without evaluating expressions, aliases or reusable workflows. */
export function parseWorkflowJobs(source: string): Definition["jobs"] {
  if (new TextEncoder().encode(source).length > maxBytes) {
    throw new InvalidResponse();
  }
  const document = parseDocument(source, { strict: true, uniqueKeys: true, schema: "core" });
  if (document.errors.length || document.warnings.length) {
    throw new InvalidResponse();
  }
  const tree: unknown = document.toJS({ maxAliasCount: 0 });
  boundedTree(tree);
  const jobs = Object.entries(record(record(tree).jobs));
  if (!jobs.length || jobs.length > 200) {
    throw new InvalidResponse();
  }
  const declarations: Job[] = jobs.map(([id, value]) => {
    if (!/^[a-zA-Z_][a-zA-Z0-9_-]{0,127}$/.test(id)) {
      throw new InvalidResponse();
    }
    const job = record(value);
    const name =
      typeof job.name === "string" && job.name.length <= 512 && !job.name.includes("${{")
        ? job.name
        : id;
    const needs =
      job.needs === undefined ? [] : typeof job.needs === "string" ? [job.needs] : job.needs;
    if (
      !Array.isArray(needs) ||
      needs.length > 100 ||
      needs.some((need) => typeof need !== "string")
    ) {
      throw new InvalidResponse();
    }
    return {
      id,
      label: name,
      bases: [...new Set([name, id])],
      needs: [...new Set(needs as string[])],
      gated: job.if !== undefined,
      reusable: typeof job.uses === "string",
    };
  });
  validateWorkflowGraph(declarations);
  return declarations;
}

/** A push uses the workflow at its immutable head. PR merge-ref and merge-group
 * definitions need stronger provenance, so are not read from the branch tip.
 */
export async function readPushDefinition(
  prefix: string,
  run: WorkflowRun,
  read: Read,
): Promise<Definition | undefined> {
  if (run.event !== "push") {
    return undefined;
  }
  return await readDefinitionAtHead(prefix, run, read);
}

/** Merge-group head is the observed merge commit. Never use an unverified PR-head file as the merge-ref definition. */
export async function readHistoricalDefinition(
  prefix: string,
  run: WorkflowRun,
  read: Read,
): Promise<Definition | undefined> {
  if (
    (run.event !== "push" && run.event !== "merge_group") ||
    !hasText(run.repositoryId) ||
    run.headRepositoryId !== run.repositoryId
  ) {
    return undefined;
  }
  return await readDefinitionAtHead(prefix, run, read);
}

async function readDefinitionAtHead(
  prefix: string,
  run: WorkflowRun,
  read: Read,
): Promise<Definition | undefined> {
  const path = run.definitionPath?.split("@")[0];
  if (!hasText(path) || !workflowPath.test(path)) {
    return undefined;
  }
  return await readDefinitionAtCommit(prefix, path, run.headSha, read);
}

export async function readDefinitionAtCommit(
  prefix: string,
  path: string,
  revision: string,
  read: Read,
): Promise<Definition> {
  if (!workflowPath.test(path)) {
    throw new InvalidResponse();
  }
  const commitSha = sha(revision);
  const response = await read(prefix + "/contents/" + path + "?ref=" + commitSha);
  const body = record(response.body);
  if (
    body.type !== "file" ||
    body.path !== path ||
    body.encoding !== "base64" ||
    typeof body.size !== "number" ||
    !Number.isSafeInteger(body.size) ||
    body.size < 1 ||
    body.size > maxBytes ||
    typeof body.content !== "string" ||
    body.content.length > maxBytes * 2
  ) {
    throw new InvalidResponse();
  }
  const bytes = Uint8Array.from(atob(body.content.replace(/\s/g, "")), (char) =>
    char.charCodeAt(0),
  );
  if (bytes.byteLength !== body.size) {
    throw new InvalidResponse();
  }
  const source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  return { commitSha, blobSha: sha(body.sha), path, jobs: parseWorkflowJobs(source) };
}

function validateWorkflowGraph(declarations: readonly Job[]): void {
  const remaining = new Map(declarations.map((job) => [job.id, job.needs.length]));
  const successors = new Map<string, string[]>();
  for (const job of declarations) {
    for (const need of job.needs) {
      if (!remaining.has(need)) {
        throw new InvalidResponse();
      }
      const next = successors.get(need) ?? [];
      next.push(job.id);
      successors.set(need, next);
    }
  }
  const ready = [...remaining].filter(([, degree]) => degree === 0).map(([id]) => id);
  for (let i = 0; i < ready.length; i++) {
    for (const id of successors.get(ready[i]!) ?? []) {
      const degree = remaining.get(id)! - 1;
      remaining.set(id, degree);
      if (degree === 0) {
        ready.push(id);
      }
    }
  }
  if (ready.length !== declarations.length) {
    throw new InvalidResponse();
  }
}
