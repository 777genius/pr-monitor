import assert from "node:assert/strict";
import { test } from "node:test";
import { coordinateSources } from "../../../src/features/github-pull-requests/adapters/source-coordinator.js";
import type { GitHubResponse } from "../../../src/index.js";

const restRequest = { path: "/repos/example/project/pulls", headers: {} };
const graphRequest = { operation: "repository-board-inventory" as const, variables: {} };
const response = (
  status = 200,
  headers: Record<string, string> = {},
  body: unknown = {},
): GitHubResponse => ({ status, headers, body });

await test("REST and GraphQL share the longest provider cooldown and do not retry", async () => {
  let now = Date.parse("2026-11-30T12:00:00Z");
  let rest = 0;
  let graph = 0;
  const sources = coordinateSources({
    now: () => new Date(now).toISOString(),
    transport: async () => {
      rest++;
      return response();
    },
    graphql: async () => {
      graph++;
      return graph === 1
        ? response(429, { "retry-after": "60", "x-ratelimit-reset": String(now / 1000 + 120) })
        : response();
    },
  });
  await assert.rejects(
    sources.graphql!(graphRequest),
    (error: unknown) =>
      error instanceof Error &&
      "safe" in error &&
      (error.safe as { kind?: string }).kind === "rate_limited",
  );
  await assert.rejects(
    sources.transport(restRequest),
    (error: unknown) =>
      error instanceof Error &&
      "safe" in error &&
      (error.safe as { kind?: string }).kind === "rate_limited",
  );
  assert.equal(rest, 0);
  now += 90_000;
  await assert.rejects(sources.graphql!(graphRequest));
  assert.equal(graph, 1);
  now += 31_000;
  assert.equal((await sources.transport(restRequest)).status, 200);
  assert.equal(rest, 1);
});

await test("GraphQL HTTP 200 rate limit errors stop REST but plain 403 remains a permission response", async () => {
  const sources = coordinateSources({
    now: () => "2026-11-30T12:00:00Z",
    transport: async () => response(403),
    graphql: async () => response(200, {}, { errors: [{ type: "RATE_LIMITED" }] }),
  });
  assert.equal((await sources.transport(restRequest)).status, 403);
  await assert.rejects(sources.graphql!(graphRequest));
  await assert.rejects(sources.transport(restRequest));
});

await test("shared concurrency is capped at four and a cancelled queued read never reaches transport", async () => {
  let active = 0,
    maximum = 0,
    calls = 0;
  const releases: (() => void)[] = [];
  const pending = async () => {
    calls++;
    active++;
    maximum = Math.max(maximum, active);
    await new Promise<void>((resolve) => {
      releases.push(resolve);
    });
    active--;
    return response();
  };
  const sources = coordinateSources({ transport: pending, graphql: pending });
  const all = [
    sources.transport(restRequest),
    sources.graphql!(graphRequest),
    sources.transport(restRequest),
    sources.graphql!(graphRequest),
  ];
  const cancel = new AbortController();
  const queued = sources.transport({ ...restRequest, signal: cancel.signal });
  const cancelled = assert.rejects(queued);
  cancel.abort();
  await cancelled;
  assert.equal(calls, 4);
  for (const release of releases) {
    release();
  }
  await Promise.all(all);
  assert.equal(maximum, 4);
});
