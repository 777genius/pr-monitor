import assert from "node:assert/strict";
import { test } from "node:test";
import type { InflightSession } from "@pr-monitor/core";
import { renderToStaticMarkup } from "react-dom/server";
import { AgentCard } from "../../../src/features/inflight/components/PanelCards.js";

const at = "2026-11-30T12:00:00.000Z";
const session: InflightSession = {
  id: "agent",
  tool: "local-session",
  title: "Agent",
  folder: "fixture",
  branch: "feature",
  state: "idle",
  model: "fixture-model",
  start: at,
  end: at,
  activity: [],
  branchActivity: {},
  lastWords: null,
  recent: [],
  activity_state: null,
  costUsd: 38.42,
  tokens: 134_000_000,
  contextPct: 58,
};

function card(showObservedTokens: boolean, tokens = session.tokens) {
  return renderToStaticMarkup(
    <AgentCard
      session={{ ...session, tokens }}
      branch="feature"
      now={Date.parse(at)}
      showObservedTokens={showObservedTokens}
    />,
  );
}

await test("legacy agent metadata preserves original layout without an added token total", () => {
  const markup = card(false);
  assert.doesNotMatch(markup, / tokens<\/span>/);
  assert.ok(markup.includes("$38.42"));
  assert.match(markup, /58% context/);
});

await test("observed agent metadata keeps known token totals, including zero, and omits unknown", () => {
  assert.ok(card(true).includes(`${(134_000_000).toLocaleString()} tokens`));
  assert.ok(card(true, 0).includes("0 tokens"));
  assert.doesNotMatch(card(true, null), / tokens<\/span>/);
});
