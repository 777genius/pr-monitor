import type {
  RepositoryBoardPullRequest,
  PullRequestSummary,
  SnapshotIssue,
} from "@pr-monitor/core";
import type { BoardCiRead } from "./board-ci-types.js";
import { mapPullRequest, mapMerge } from "./mapping.js";
import { array, record, InvalidResponse, timestamp } from "./validation.js";
import { mapQueue } from "./board-details-mapping.js";
import { graphqlRoot, issue } from "./board-values.js";
import { SourceFailure, rejectHttp } from "./errors.js";
import { truncated } from "./pagination.js";

interface Verification {
  issues: readonly SnapshotIssue[];
  mergeStateConfirmed: boolean;
}

interface QueueVerification {
  queue: RepositoryBoardPullRequest["queue"];
  unchanged: boolean;
  issues: readonly SnapshotIssue[];
}

function queueProof(pr: RepositoryBoardPullRequest, body: unknown): QueueVerification {
  const root = graphqlRoot(body);
  if (root.hasErrors) {
    return {
      queue: null,
      unchanged: false,
      issues: [issue("merge_queue", "unknown", "The current merge queue could not be verified.")],
    };
  }
  const nodes = array(root.data.nodes);
  const node = nodes.length === 1 ? record(nodes[0]) : null;
  if (node?.id !== pr.nodeId || node.mergeQueueEntry === undefined) {
    throw new InvalidResponse();
  }
  const queue = mapQueue(node.mergeQueueEntry);
  const expected = pr.queue;
  const unchanged =
    queue !== null &&
    expected !== null &&
    queue.id === expected.id &&
    queue.enqueuedAt === expected.enqueuedAt &&
    queue.headCommit?.sha === expected.headCommit?.sha &&
    queue.headCommit?.repositoryId === expected.headCommit?.repositoryId;
  return {
    queue,
    unchanged,
    issues: unchanged
      ? []
      : [issue("merge_queue", "head_changed", "The merge queue changed while loading.")],
  };
}

export async function verifyBoardQueue(
  pr: RepositoryBoardPullRequest,
  input: BoardCiRead,
): Promise<QueueVerification> {
  try {
    if (!input.queueRead) {
      throw new InvalidResponse();
    }
    const response = await input.queueRead({
      operation: "repository-board-details",
      variables: { ids: [pr.nodeId] },
      ...(input.request.signal ? { signal: input.request.signal } : {}),
    });
    if (response.status !== 200) {
      rejectHttp(response, timestamp(input.reader.now()));
    }
    return queueProof(pr, response.body);
  } catch (error) {
    if (!(error instanceof SourceFailure) || !error.truncated) {
      throw error;
    }
    return { queue: null, unchanged: false, issues: [truncated("merge_queue")] };
  }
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
  const current = mapPullRequest(
    response.body,
    input.request.repository,
    input.reader.expectedRepositoryId,
  );
  if (current.number !== pr.number) {
    throw new InvalidResponse();
  }
  return pr.state === "merged"
    ? verifyMerged(current, response.body, targetSha, input)
    : verifyOpen(current, response.body, pr);
}
