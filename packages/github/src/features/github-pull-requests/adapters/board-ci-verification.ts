import type {
  RepositoryBoardPullRequest,
  PullRequestSummary,
  SnapshotIssue,
} from "@pr-monitor/core";
import type { BoardCiRead } from "./board-ci-types.js";
import { mapPullRequest, mapMerge } from "./mapping.js";
import { record, InvalidResponse } from "./validation.js";

interface Verification {
  issues: readonly SnapshotIssue[];
  mergeStateConfirmed: boolean;
}

function verifyMerged(
  current: PullRequestSummary,
  body: unknown,
  targetSha: string,
  input: BoardCiRead,
): Verification {
  const raw = record(body);
  const unchanged =
    current.state === "merged" &&
    current.baseBranch === input.board.defaultBranch &&
    typeof raw.merge_commit_sha === "string" &&
    raw.merge_commit_sha.toLowerCase() === targetSha.toLowerCase();
  return {
    issues: unchanged
      ? []
      : [
          {
            section: "head",
            code: "head_changed",
            message: "Merge commit evidence changed during the read.",
            retryAt: null,
          },
        ],
    mergeStateConfirmed: false,
  };
}

function verifyOpen(
  current: PullRequestSummary,
  body: unknown,
  pr: RepositoryBoardPullRequest,
): Verification {
  const merge = mapMerge(body);
  const unchanged =
    current.headSha === pr.headSha.toLowerCase() &&
    current.state === pr.state &&
    current.baseBranch === pr.baseBranch &&
    current.draft === pr.draft;
  return {
    issues: unchanged
      ? []
      : [
          {
            section: "head",
            code: "head_changed",
            message: "The pull request changed while loading.",
            retryAt: null,
          },
        ],
    mergeStateConfirmed:
      unchanged &&
      merge.mergeable === true &&
      merge.state.toLowerCase() === "clean" &&
      pr.mergeable === true &&
      pr.mergeState?.toLowerCase() === "clean",
  };
}

export async function verifyBoardHead(
  pr: RepositoryBoardPullRequest,
  targetSha: string,
  input: BoardCiRead,
): Promise<Verification> {
  const response = await input.verifyRead(`${input.prefix}/pulls/${pr.number}`);
  const current = mapPullRequest(response.body, input.request.repository);
  if (current.number !== pr.number) {
    throw new InvalidResponse();
  }
  return pr.state === "merged"
    ? verifyMerged(current, response.body, targetSha, input)
    : verifyOpen(current, response.body, pr);
}
