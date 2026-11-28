import assert from "node:assert/strict";
import { elapsedMs, formatDuration } from "@pr-monitor/core";
import { createGitHubReader, parseGitHubRemote } from "@pr-monitor/github";
import { githubGroup } from "@pr-monitor/github/module";
import { PullRequestList } from "@pr-monitor/react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

assert.deepEqual(parseGitHubRemote("git@github.com:example/repository.git"), {
  provider: "github",
  owner: "example",
  repo: "repository",
});
assert.equal(formatDuration(elapsedMs("2026-11-28T00:00:00Z", "2026-11-28T00:02:03Z")), "2m 3s");
const reader = createGitHubReader({
  transport: async () => ({ status: 200, headers: {}, body: [] }),
});
const result = await reader.list({
  repository: { provider: "github", owner: "example", repo: "repository" },
});
assert.equal(result.ok, true);
assert.equal(typeof githubGroup, "object");
const html = renderToStaticMarkup(
  createElement(PullRequestList, { items: [], onSelect: () => {} }),
);
assert.match(html, /No open pull requests/);
console.log(
  "Packed core, GitHub, Get Modular and React public entrypoints passed in an isolated consumer.",
);
