import assert from "node:assert/strict";
import { stat } from "node:fs/promises";
import { elapsedMs, formatDuration, projectRepositoryBoardToInflight } from "@pr-monitor/core";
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
assert.equal(typeof projectRepositoryBoardToInflight, "function");
// The board is a browser/bundler entrypoint: Node cannot execute its CSS or
// raw SVG imports. Resolve the actual installed export and verify its assets.
const boardEntry = new URL(import.meta.resolve("@pr-monitor/react/inflight"));
for (const file of [
  "./InflightBoard.js",
  "./InflightBoard.d.ts",
  "./inflight.css",
  "./components/Timeline.css",
  "./components/RunSheet.css",
  "./assets/AlloVariable.woff2",
  "./assets/Allo-OFL.txt",
  "./assets/conductor.png",
  "./assets/opencode.png",
]) {
  const info = await stat(new URL(file, boardEntry));
  assert.ok(info.isFile() && info.size > 0, `Missing packed Inflight file: ${file}`);
}

console.log(
  "Packed core, GitHub, Get Modular and React public entrypoints passed in an isolated consumer.",
);
