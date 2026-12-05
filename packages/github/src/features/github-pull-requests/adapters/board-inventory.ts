import type { BoardContext, BoardState } from "./board-context.js";
import { issue, graphqlRoot, nullableString } from "./board-values.js";
import { mapInventoryPullRequest } from "./board-inventory-mapping.js";
import { rejectHttp } from "./errors.js";
import { InvalidResponse, array, record, string, timestamp, hasText } from "./validation.js";
import { assertRepositoryIdentity } from "./repository-binding.js";

interface InventoryPage {
  states: readonly string[];
  history: boolean;
  after: string | null;
}

async function inventoryPage(context: BoardContext, state: BoardState, page: InventoryPage) {
  const { request, graphql, now } = context;
  const { states, history, after } = page;
  state.remainingCalls--;
  const response = await graphql({
    operation: "repository-board-inventory",
    variables: {
      owner: request.repository.owner,
      name: request.repository.repo,
      states,
      first: 100,
      after,
    },
    ...(request.signal ? { signal: request.signal } : {}),
  });
  if (response.status !== 200) {
    rejectHttp(response, timestamp(now()));
  }
  const root = graphqlRoot(response.body);
  const repository = record(root.data.repository);
  assertRepositoryIdentity(repository.id, context.expectedRepositoryId);
  const id = string(repository.id, 256);
  if (!id) {
    throw new InvalidResponse();
  }
  if (state.repositoryId !== null && state.repositoryId !== id) {
    throw new InvalidResponse();
  }
  state.repositoryId = id;
  const defaultRef = repository.defaultBranchRef;
  if (defaultRef !== null && defaultRef !== undefined) {
    state.defaultBranch = string(record(defaultRef).name, 512);
  }
  const connection = record(repository.pullRequests);
  const nodes = array(connection.nodes).map((node) =>
    mapInventoryPullRequest(node, request.repository),
  );
  for (const pr of nodes) {
    if (!history || Date.parse(pr.updatedAt) >= Date.parse(request.windowStart)) {
      state.inventory.set(pr.nodeId, { ...pr, repository: request.repository });
    }
  }
  if (root.hasErrors) {
    state.issues.push(
      issue("repository", "unknown", "GitHub returned incomplete repository inventory data."),
    );
    if (history) {
      state.historyCoverage = "partial";
    } else {
      state.openCoverage = "partial";
    }
  }
  const pageInfo = record(connection.pageInfo);
  return {
    nodes,
    hasNext: pageInfo.hasNextPage === true,
    cursor: nullableString(pageInfo.endCursor, 512),
  };
}

export async function readInventory(
  context: BoardContext,
  state: BoardState,
  states: readonly string[],
  history: boolean,
): Promise<void> {
  const { request, maxPages } = context;
  let after: string | null = null;
  let complete = false;
  for (let page = 1; page <= maxPages; page++) {
    request.signal?.throwIfAborted();
    if (state.remainingCalls === 0) {
      state.issues.push(
        issue("repository", "truncated", "The repository GraphQL request budget was reached."),
      );
      break;
    }
    const { nodes, hasNext, cursor } = await inventoryPage(context, state, {
      states,
      history,
      after,
    });
    if (history && nodes.some((pr) => Date.parse(pr.updatedAt) < Date.parse(request.windowStart))) {
      complete = true;
      break;
    }
    if (!hasNext) {
      complete = true;
      break;
    }
    if (!hasText(cursor) || cursor === after) {
      state.issues.push(
        issue(
          "repository",
          "truncated",
          "GitHub pagination did not advance; some pull requests are not shown.",
        ),
      );
      break;
    }
    after = cursor;
    if (page === maxPages) {
      state.issues.push(
        issue("repository", "truncated", "The repository inventory page limit was reached."),
      );
    }
  }
  if (!complete) {
    if (history) {
      state.historyCoverage = "partial";
    } else {
      state.openCoverage = "partial";
    }
  }
}
