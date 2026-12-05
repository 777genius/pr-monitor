import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assemblyFor,
  declareModule,
  entriesOf,
  implement,
  type Assembly,
} from "@get-modular/assembly";
import {
  checkNamespaces,
  checkWiring,
  isolate,
  smoke,
  type WiringOracle,
} from "@get-modular/conformance";
import {
  GitHubHost,
  githubGroup,
  githubModule,
  type GitHubCapabilities,
} from "../../src/module.js";
import { fixture, now, repository } from "../features/github-pull-requests/fixture.js";

const hostDeclaration = declareModule({
  moduleId: "pr-monitor/test-host/github",
  implementationId: "pr-monitor/test-host/github/default",
  owner: { authority: "pr-monitor", path: ["test-host"] },
  provides: [GitHubHost.provide()],
  slots: [],
});
const hostModule = implement<GitHubCapabilities>()(hostDeclaration, async () => ({
  instance: undefined,
  capabilities: { "pr-monitor/github/host": { transport: fixture().transport, now: () => now } },
}));
const modules = [githubGroup, hostModule] as const;
function compose(api: Assembly<GitHubCapabilities>) {
  return api.prepare({
    profileId: "pr-monitor/test-host",
    modules,
    roots: { reader: githubModule },
  });
}
const expected: WiringOracle = {
  providers: {
    "pr-monitor/github/host": "pr-monitor/test-host/github/default",
    "pr-monitor/github/reader": "pr-monitor/github/reader/default",
  },
  roots: ["pr-monitor/github/reader/default"],
};

await test("Get Modular builds the same reader through its feature-owned static group", async () => {
  const prepared = await compose(assemblyFor<GitHubCapabilities>());
  assert.equal(prepared.status, "prepared");
  const declarations = entriesOf(modules).map((entry) => entry.declaration);
  checkWiring(prepared.composition, [expected], { declarations });
  checkNamespaces({ namespace: "pr-monitor", declarations });
  await smoke({ api: assemblyFor<GitHubCapabilities>(), compose });
});

await test("a caller can replace the host transport without importing internals", async () => {
  await using reader = await isolate(githubModule, {
    dependencies: { host: { transport: fixture().transport, now: () => now } },
  });
  const result = await reader.capabilities["pr-monitor/github/reader"].list({ repository });
  assert.ok(result.ok);
  assert.equal(result.value.items[0]?.number, 3);
});

await test("missing credential-owning host binding is rejected during preparation", async () => {
  const result = await assemblyFor<GitHubCapabilities>().prepare({
    profileId: "pr-monitor/missing-host",
    modules: [githubGroup],
    roots: { reader: githubModule },
  });
  assert.notEqual(result.status, "prepared");
});

await test("the trusted GitHubHost capability preserves the optional immutable repository binding", async () => {
  const api = fixture();
  await using reader = await isolate(githubModule, {
    dependencies: {
      host: {
        transport: api.transport,
        now: () => now,
        expectedRepositoryId: "expected-repository",
      },
    },
  });
  const result = await reader.capabilities["pr-monitor/github/reader"].list({ repository });
  assert.ok(!result.ok);
  assert.equal(result.error.kind, "invalid_request");
  assert.equal(api.calls.length, 1);
});
