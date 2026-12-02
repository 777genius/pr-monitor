import assert from "node:assert/strict";
import { test } from "node:test";
import type { InflightSnapshot } from "@pr-monitor/core";
import { renderToStaticMarkup } from "react-dom/server";
import { InflightBoard } from "../../../src/features/inflight/InflightBoard.js";

const at = "2026-11-30T12:00:00.000Z";
const snapshot: InflightSnapshot = {
  generatedAt: at,
  windowStart: "2026-11-29T06:00:00.000Z",
  repo: "example/repo",
  prs: [],
  sessions: [],
  medians: { checks: 900, queue: 0, verify: 0, deploy: 0 },
  p90: { checks: 1800, queue: 0, verify: 0, deploy: 0 },
  workflow: [],
  jobDurations: {},
  etaFactor: { checks: 1, queue: 1 },
  etaBand: { checks: 0, queue: 0 },
  sources: { githubAt: at, localAt: "", githubError: null },
  accuracy: { checks: null, live: null },
  registry: { builds: {}, live: [], readAt: at },
};

await test("the public board renders scoped controls without a DOM portal during SSR", () => {
  assert.equal(typeof document, "undefined");
  const markup = renderToStaticMarkup(
    <InflightBoard
      snapshot={snapshot}
      projectKey="ssr-board"
      clock={Date.parse(at)}
      isActive={false}
      refresh={null}
      onRefresh={() => {
        assert.fail("Server rendering must not refresh provider data.");
      }}
      onOpenUrl={() => {
        assert.fail("Server rendering must not navigate.");
      }}
    />,
  );
  assert.match(markup, /class="inflight-board"/);
  assert.match(markup, /data-theme="dark"/);
  assert.match(markup, /class="topbar"/);
  assert.match(markup, /Display/);
  assert.match(markup, /aria-label="Zoom out"/);
  assert.match(markup, /aria-label="Zoom in"/);
  assert.doesNotMatch(markup, /role="tooltip"|boundaryElement|\[object HTMLElement\]/);
});
