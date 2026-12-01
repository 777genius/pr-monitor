import type { GitHubGraphQLTransport, GitHubReaderOptions } from "./transport.js";
import { createRepositoryBoardReaderFromSources } from "./repository-board-reader.js";
import { boundedLimit } from "./board-values.js";
import { SourceFailure } from "./errors.js";

/** Final queue proofs share the inventory's source owner and total request budget. */
export function createBoardGraphQLSlice(sources: GitHubReaderOptions) {
  const maximum = boundedLimit(sources.maxBoardGraphQLCalls, 40, 40);
  const inventoryCalls = Math.min(maximum, Math.max(3, maximum - 4));
  const source = sources.graphql ?? sources.transport.graphql;
  let remaining = maximum;
  const queueRead: GitHubGraphQLTransport | undefined = source
    ? (request) => {
        if (remaining === 0) {
          throw new SourceFailure(
            {
              kind: "unknown",
              message: "The repository GraphQL request budget was reached.",
              retryAt: null,
            },
            true,
          );
        }
        remaining--;
        return source(request);
      }
    : undefined;
  return {
    inventory: createRepositoryBoardReaderFromSources({
      ...sources,
      maxBoardGraphQLCalls: inventoryCalls,
      ...(queueRead ? { graphql: queueRead } : {}),
    }),
    queueRead,
  };
}
