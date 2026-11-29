import assert from "node:assert/strict";
import { test } from "node:test";
import type { PullRequestSnapshot, ReaderError, WorkflowJob, WorkflowRun } from "@pr-monitor/core";
import { PullRequestList, PullRequestTimeline } from "../../../src/index.js";
import { renderToStaticMarkup } from "react-dom/server";

const now = "2026-11-28T12:30:00.000Z";
const headSha = "a".repeat(40);
const snapshot: PullRequestSnapshot = {
  pullRequest: {
    repository: { provider: "github", owner: "fixture", repo: "read-only" },
    number: 42,
    title: "Keep checks and reviews separate",
    url: "https://github.com/fixture/read-only/pull/42",
    author: "contributor",
    headSha,
    headBranch: "feature/monitor",
    baseBranch: "main",
    state: "open",
    draft: false,
    createdAt: "2026-11-28T11:00:00.000Z",
    updatedAt: now,
  },
  checks: [
    {
      id: "check:1",
      context: "app:1/build",
      name: "Build",
      headSha,
      status: "completed",
      conclusion: "success",
      startedAt: "2026-11-28T12:00:00.000Z",
      completedAt: "2026-11-28T12:05:00.000Z",
      url: "https://github.com/fixture/read-only/actions/runs/1",
      source: "check",
    },
  ],
  runs: [],
  reviews: [],
  merge: { mergeable: true, state: "clean" },
  coverage: { checks: "complete", workflows: "complete", jobs: "complete", reviews: "complete" },
  fetchedAt: now,
  issues: [],
};

const job: WorkflowJob = {
  id: 12,
  name: "Linux / Node 24",
  status: "completed",
  conclusion: "success",
  createdAt: "2026-11-28T12:00:00.000Z",
  startedAt: "2026-11-28T12:02:00.000Z",
  completedAt: "2026-11-28T12:05:00.000Z",
  url: "https://github.com/fixture/read-only/actions/runs/1/job/12",
};
const run: WorkflowRun = {
  id: 1,
  workflowId: 5,
  name: "CI",
  headSha,
  attempt: 2,
  status: "completed",
  conclusion: "success",
  createdAt: "2026-11-27T12:00:00.000Z",
  startedAt: "2026-11-28T12:00:00.000Z",
  updatedAt: "2026-11-28T12:05:00.000Z",
  url: "https://github.com/fixture/read-only/actions/runs/1",
  jobs: [job],
};

function render(value: PullRequestSnapshot = snapshot, error?: ReaderError): string {
  return renderToStaticMarkup(<PullRequestTimeline snapshot={value} now={now} error={error} />);
}

await test("list accessible names expose state and terminal states override the historical draft flag", () => {
  for (const [state, draft, label] of [
    ["open", false, "Open"],
    ["open", true, "Draft"],
    ["closed", true, "Closed"],
    ["merged", true, "Merged"],
  ] as const) {
    const html = renderToStaticMarkup(
      <PullRequestList
        items={[{ ...snapshot.pullRequest, state, draft }]}
        onSelect={() => {
          // Static rendering does not dispatch selection.
        }}
      />,
    );
    assert.ok(
      html.includes(
        `aria-label="Open pull request #42: Keep checks and reviews separate (${label})"`,
      ),
    );
    if (label !== "Open") {
      assert.ok(html.includes(`>${label}<`));
    }
    if (label !== "Draft") {
      assert.doesNotMatch(html, />Draft</);
    }
  }
});

await test("green CI, pending review and unknown merge eligibility remain separate accessible lanes", () => {
  const html = render();
  assert.match(html, /aria-label="CI lane"/);
  assert.match(html, /aria-label="Review lane"/);
  assert.match(html, /aria-label="Merge lane"/);
  assert.match(html, />Passed</);
  assert.match(html, /Awaiting approval on this head/);
  assert.match(html, /Eligibility not established/);
  assert.doesNotMatch(html, /Ready to merge|Merge ready/);
  assert.match(html, /PR age 1h 30m/);
  assert.match(html, /5m 0s/);
});

await test("workflow rerun history retains attempts and independently measured job queue/execution", () => {
  const first: WorkflowRun = {
    ...run,
    attempt: 1,
    conclusion: "failure",
    jobs: [{ ...job, id: 11, conclusion: "failure" }],
  };
  const html = render({ ...snapshot, runs: [first, run] });
  assert.match(html, /Attempt 1/);
  assert.match(html, /Attempt 2/);
  assert.match(html, /aria-label="Workflow run 1 attempt 2"/);
  assert.match(html, new RegExp(`aria-label="Head commit ${headSha}"`));
  assert.match(html, /Queue wait/);
  assert.match(html, /Execution/);
  assert.match(html, /2m 0s/);
  assert.match(html, /3m 0s/);
  assert.doesNotMatch(html, /24h|1d 0h/);
});

await test("completed runs never use updatedAt or absent job timestamps as execution evidence", () => {
  const html = render({
    ...snapshot,
    runs: [{ ...run, jobs: [{ ...job, createdAt: null, completedAt: null }] }],
    checks: [],
  });
  assert.match(html, />Unknown</);
  assert.doesNotMatch(html, /3m 0s|5m 0s/);
});

await test("queued and skipped checks stay distinct and never become a pass", () => {
  const skipped = snapshot.checks[0];
  assert.ok(skipped);
  const skippedHtml = render({ ...snapshot, checks: [{ ...skipped, conclusion: "skipped" }] });
  assert.match(skippedHtml, /Needs attention/);
  assert.match(skippedHtml, />Skipped</);
  assert.doesNotMatch(skippedHtml, />Passed</);
  const queuedHtml = render({
    ...snapshot,
    checks: [
      { ...skipped, status: "queued", conclusion: null, startedAt: null, completedAt: null },
    ],
  });
  assert.match(queuedHtml, />Queued</);
  assert.doesNotMatch(queuedHtml, />Passed</);
});

await test("stale snapshots and refresh errors keep prior data explicit and mute success styling", () => {
  const staleHtml = render({ ...snapshot, fetchedAt: "2026-11-28T12:20:00.000Z" });
  assert.match(staleHtml, /Showing a saved snapshot/);
  assert.match(staleHtml, /Last successful snapshot/);
  assert.doesNotMatch(staleHtml, /--pr-monitor-positive/);
  const errorHtml = render(snapshot, {
    kind: "rate_limited",
    message: "GitHub rate limit reached.",
    retryAt: "2026-11-28T13:00:00.000Z",
  });
  assert.match(errorHtml, /role="alert"/);
  assert.match(errorHtml, /Next permitted attempt/);
  assert.match(errorHtml, /Showing a saved snapshot/);
  assert.doesNotMatch(errorHtml, /--pr-monitor-positive/);
});

await test("incomplete source coverage is visible and does not advertise a clean result", () => {
  const html = render({
    ...snapshot,
    coverage: { ...snapshot.coverage, checks: "partial" },
    issues: [
      {
        section: "checks",
        code: "truncated",
        message: "More checks exist than the configured limit.",
        retryAt: null,
      },
    ],
  });
  assert.match(html, /aria-label="Incomplete data"/);
  assert.match(html, /More checks exist than the configured limit/);
  assert.match(html, /Not fully known/);
  assert.doesNotMatch(html, />Passed</);
});

await test("old-head reviews and runs remain visibly identified", () => {
  const html = render({
    ...snapshot,
    runs: [{ ...run, headSha: "b".repeat(40) }],
    reviews: [
      {
        id: 8,
        author: "reviewer",
        state: "approved",
        commitSha: "b".repeat(40),
        submittedAt: now,
        url: "https://github.com/fixture/read-only/pull/42#pullrequestreview-8",
      },
    ],
  });
  assert.match(html, /Previous head/);
  assert.match(html, /Awaiting approval on this head/);
  assert.match(html, /bbbbbbbbbbbb/);
});

await test("old-head running observations freeze at their snapshot even while the new head is fresh", () => {
  const check = snapshot.checks[0];
  assert.ok(check);
  const previousHead = "b".repeat(40);
  const html = render({
    ...snapshot,
    fetchedAt: "2026-11-28T12:29:30.000Z",
    checks: [
      {
        ...check,
        headSha: previousHead,
        status: "in_progress",
        conclusion: null,
        completedAt: null,
      },
    ],
    runs: [
      {
        ...run,
        headSha: previousHead,
        status: "in_progress",
        conclusion: null,
        jobs: [{ ...job, status: "in_progress", conclusion: null, completedAt: null }],
      },
    ],
  });
  assert.match(html, /Previous head/);
  assert.match(html, />29m 30s</);
  assert.match(html, />27m 30s</);
  assert.doesNotMatch(html, />30m 0s<|>28m 0s</);
});

await test("untrusted provider text is escaped and links reject unsafe destinations", () => {
  for (const url of [
    "javascript:alert(1)",
    "https://github.com.attacker.test/steal",
    "https://user:secret@github.com/fixture/read-only",
    "http://github.com/fixture/read-only",
    "https://github.com:444/fixture/read-only",
  ]) {
    const html = render({
      ...snapshot,
      pullRequest: { ...snapshot.pullRequest, title: "<img src=x onerror=alert(1)>", url },
      checks: [],
    });
    assert.doesNotMatch(html, /<img|href=/);
    assert.match(html, /&lt;img/);
  }
  assert.match(render(), /rel="noopener noreferrer"/);
});

await test("list exposes controlled selection, draft status and bounded pagination state", () => {
  const html = renderToStaticMarkup(
    <PullRequestList
      items={[{ ...snapshot.pullRequest, draft: true }]}
      selectedNumber={42}
      onSelect={() => {
        assert.fail("Server rendering must not invoke selection.");
      }}
      onLoadMore={() => {
        assert.fail("Server rendering must not invoke pagination.");
      }}
      loading
    />,
  );
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /aria-current="true"/);
  assert.match(html, /Open pull request #42/);
  assert.match(html, />Draft</);
  assert.match(html, /disabled=""/);
  assert.match(html, /Load more pull requests/);
});

await test("failed empty list never presents a successful no-results state", () => {
  const html = renderToStaticMarkup(
    <PullRequestList
      items={[]}
      onSelect={() => {
        assert.fail("Server rendering must not invoke selection.");
      }}
      error={{ kind: "unauthorized", message: "Sign in with GitHub CLI.", retryAt: null }}
    />,
  );
  assert.match(html, /Pull requests could not be loaded/);
  assert.doesNotMatch(html, /No open pull requests/);
});
