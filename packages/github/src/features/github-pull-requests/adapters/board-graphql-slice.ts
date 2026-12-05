import type { GitHubGraphQLTransport, GitHubReaderOptions } from "./transport.js";
import { createRepositoryBoardReaderFromSources } from "./repository-board-reader.js";
import { boundedLimit } from "./board-values.js";
import { SourceFailure } from "./errors.js";

const exhausted = () =>
  new SourceFailure(
    {
      kind: "unknown",
      message: "The repository GraphQL request budget was reached.",
      retryAt: null,
    },
    true,
  );

/** Inventory, optional proofs and final queue fences share one bounded source owner. */
export function createBoardGraphQLSlice(sources: GitHubReaderOptions, includeHistory = false) {
  const maximum = boundedLimit(sources.maxBoardGraphQLCalls, 40, 40);
  let queueReserve = Math.min(4, Math.max(0, maximum - 3));
  let definitionCalls = Math.min(includeHistory ? 6 : 4, Math.max(0, maximum - 3 - queueReserve));
  const inventoryCalls = maximum - queueReserve;
  const source = sources.graphql ?? sources.transport.graphql;
  let remaining = maximum;
  const read: GitHubGraphQLTransport | undefined = source
    ? (request) => {
        if (remaining === 0) {
          throw exhausted();
        }
        remaining--;
        return source(request);
      }
    : undefined;
  const queueRead: GitHubGraphQLTransport | undefined = read
    ? (request) => {
        queueReserve = Math.max(0, queueReserve - 1);
        return read(request);
      }
    : undefined;
  const definitionRead: GitHubGraphQLTransport | undefined = read
    ? (request) => {
        if (definitionCalls === 0 || remaining <= queueReserve) {
          throw exhausted();
        }
        definitionCalls--;
        return read(request);
      }
    : undefined;
  let shippingCalls = 1;
  const shippingRead: GitHubGraphQLTransport | undefined = read
    ? (request) => {
        if (shippingCalls === 0 || remaining <= queueReserve) {
          throw exhausted();
        }
        shippingCalls--;
        return read(request);
      }
    : undefined;
  return {
    inventory: createRepositoryBoardReaderFromSources({
      ...sources,
      maxBoardGraphQLCalls: inventoryCalls,
      ...(read ? { graphql: read } : {}),
    }),
    queueRead,
    definitionRead,
    shippingRead,
  };
}
