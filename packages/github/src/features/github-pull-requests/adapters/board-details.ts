import type { RepositoryBoardPullRequest } from "@pr-monitor/core";
import type { BoardContext, BoardState } from "./board-context.js";
import { issue, graphqlRoot, chunks, compareUpdated } from "./board-values.js";
import { mapDetails } from "./board-details-mapping.js";
import { rejectHttp } from "./errors.js";
import { array, record, string, timestamp } from "./validation.js";

interface DetailResult {
  batch: RepositoryBoardPullRequest[];
  byId: Map<string, Record<string, unknown>>;
  hasErrors: boolean;
}

async function readBatch(
  context: BoardContext,
  state: BoardState,
  batch: RepositoryBoardPullRequest[],
): Promise<DetailResult> {
  const { request, graphql, now } = context;
  state.remainingCalls--;
  const response = await graphql({
    operation: "repository-board-details",
    variables: { ids: batch.map((pr) => pr.nodeId) },
    ...(request.signal ? { signal: request.signal } : {}),
  });
  if (response.status !== 200) {
    rejectHttp(response, timestamp(now()));
  }
  const root = graphqlRoot(response.body);
  const nodes = array(root.data.nodes);
  const byId = new Map(
    nodes.flatMap((node) => {
      if (node === null || node === undefined) {
        return [];
      }
      const row = record(node);
      return [[string(row.id, 256), row] as const];
    }),
  );
  return { batch, byId, hasErrors: root.hasErrors };
}

function applyDetailRow(
  state: BoardState,
  result: DetailResult,
  pr: RepositoryBoardPullRequest,
): void {
  const node = result.byId.get(pr.nodeId);
  if (!node) {
    state.detailCoverage.metadata = "partial";
    state.detailCoverage.reviews = "partial";
    state.detailCoverage.timeline = "partial";
    state.issues.push(
      issue(
        "repository",
        "truncated",
        "A pull request detail record was missing from the repository response.",
      ),
    );
    return;
  }
  const detail = mapDetails(pr, node);
  state.inventory.set(
    pr.nodeId,
    result.hasErrors
      ? { ...detail.value, reviewThreadsComplete: false, timelineComplete: false }
      : detail.value,
  );
  state.cursors.set(pr.nodeId, {
    reviewAfter: detail.reviewAfter,
    timelineBefore: detail.timelineBefore,
    reviewPages: 1,
    timelinePages: 1,
    trustworthy: !result.hasErrors,
  });
}

function applyDetails(state: BoardState, result: DetailResult): void {
  if (result.hasErrors) {
    state.detailCoverage.metadata = "partial";
    state.detailCoverage.reviews = "partial";
    state.detailCoverage.timeline = "partial";
    state.issues.push(
      issue(
        "reviews",
        "unknown",
        "Some pull-request review or timeline details could not be read.",
      ),
    );
  }
  for (const pr of result.batch) {
    applyDetailRow(state, result, pr);
  }
}

export async function readDetails(context: BoardContext, state: BoardState): Promise<void> {
  const listed = [...state.inventory.values()].toSorted(compareUpdated);
  const detailTargets = listed.slice(0, Math.min(context.maxDetails, state.remainingCalls * 10));
  if (detailTargets.length < listed.length) {
    state.detailCoverage.metadata = "partial";
    state.detailCoverage.reviews = "partial";
    state.detailCoverage.timeline = "partial";
    state.issues.push(
      issue(
        "repository",
        "truncated",
        "The repository detail budget was reached; remaining rows have partial metadata.",
      ),
    );
  }
  const batches = chunks(detailTargets, 10);
  for (let start = 0; start < batches.length; start += 3) {
    const results = await Promise.all(
      batches.slice(start, start + 3).map((batch) => readBatch(context, state, batch)),
    );
    for (const result of results) {
      applyDetails(state, result);
    }
  }
}
