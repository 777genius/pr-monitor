import type {
  RepositoryBoardPullRequest,
  RepositoryBoardSnapshot,
} from "../models/repository-board.js";
import { hasText } from "./upstream/src/lib/text.js";
import type { Pr as InflightPr } from "./upstream/src/model.js";

function key(branch: string, sha: string): string {
  return JSON.stringify([branch, sha.toLowerCase()]);
}

function stackCandidates(
  board: RepositoryBoardSnapshot,
): Map<string, RepositoryBoardPullRequest[]> {
  const candidates = new Map<string, RepositoryBoardPullRequest[]>();
  for (const pr of board.pullRequests) {
    if (
      pr.state !== "open" ||
      pr.headRepositoryId !== board.repositoryId ||
      !/^[a-f0-9]{40,64}$/i.test(pr.headSha)
    ) {
      continue;
    }
    const id = key(pr.headBranch, pr.headSha);
    const entries = candidates.get(id) ?? [];
    entries.push(pr);
    candidates.set(id, entries);
  }
  return candidates;
}

function cyclicParents(parents: Map<number, number>): Set<number> {
  const invalid = new Set<number>();
  for (const start of parents.keys()) {
    const seen = new Set<number>();
    let current: number | undefined = start;
    while (current !== undefined) {
      if (seen.has(current) || invalid.has(current)) {
        for (const number of seen) {
          invalid.add(number);
        }
        break;
      }
      seen.add(current);
      current = parents.get(current);
    }
  }
  return invalid;
}

export function projectStacks(board: RepositoryBoardSnapshot, rows: InflightPr[]): void {
  const candidates = stackCandidates(board);
  const parents = new Map<number, number>();
  for (const pr of board.pullRequests) {
    if (pr.state !== "open" || !hasText(pr.baseSha) || pr.baseBranch === board.defaultBranch) {
      continue;
    }
    const matches = candidates.get(key(pr.baseBranch, pr.baseSha)) ?? [];
    if (matches.length === 1 && matches[0]!.number !== pr.number) {
      parents.set(pr.number, matches[0]!.number);
    }
  }
  // Drop all links whose ancestry reaches a cycle. The upstream renderer assumes a DAG.
  const invalid = cyclicParents(parents);
  const byNumber = new Map(rows.map((row) => [row.number, row]));
  for (const [child, parent] of parents) {
    if (invalid.has(child)) {
      continue;
    }
    const childRow = byNumber.get(child);
    const parentRow = byNumber.get(parent);
    if (!childRow || !parentRow) {
      continue;
    }
    childRow.stackParent = parent;
    parentRow.stackChildren.push(child);
  }
  for (const row of rows) {
    row.stackChildren = row.stackChildren.toSorted((a, b) => a - b);
  }
}
