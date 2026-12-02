import assert from "node:assert/strict";
import { projectRepositoryBoardToInflight } from "@pr-monitor/core";
import { createGitHubReader, type GitHubReaderOptions } from "../../../src/index.js";
import { fixture, pull } from "./fixture.js";
import {
  boardRun,
  createReader,
  details,
  headRepo,
  now,
  ok,
  pr,
  relation,
  repository,
  windowStart,
} from "./board-fixture.js";

export const oldHead = "a".repeat(40);
export const newHead = "b".repeat(40);
const iso = (offset: number) => new Date(Date.parse(now) + offset).toISOString();

export function providerRun(id: number, head = oldHead) {
  return {
    ...boardRun,
    id,
    workflow_id: id + 100,
    head_sha: head,
    run_attempt: 1,
    event: "pull_request",
    status: "in_progress",
    conclusion: null as string | null,
    created_at: iso(-120_000),
    run_started_at: iso(-119_000),
    updated_at: iso(-60_000),
    pull_requests: [{ ...relation(3), head: { sha: head, repo: { id: headRepo.id } } }],
  };
}
type ProviderRun = ReturnType<typeof providerRun>;
export interface ReconciliationState {
  head: string;
  clock: number;
  visible: number[];
  runs: Map<number, ProviderRun>;
  detailPatch: Record<string, unknown>;
  detailStatus: number;
  partialJobs: boolean;
  wrongJobIdentity: boolean;
  changeHeadDuringOldRead: string | null;
  actionsStatus: number;
}

function jobs(run: ProviderRun, partial: boolean, wrongIdentity: boolean) {
  const response = ok({
    total_count: partial ? 101 : 1,
    jobs: [
      {
        id: run.id + 1000,
        run_id: wrongIdentity ? run.id + 1 : run.id,
        run_attempt: run.run_attempt,
        head_sha: run.head_sha,
        name: "Tests",
        status: run.status,
        conclusion: run.conclusion,
        created_at: run.created_at,
        started_at: run.run_started_at,
        completed_at: run.status === "completed" ? iso(45_000) : null,
        html_url: null,
      },
    ],
  });
  return partial ? { ...response, headers: { link: '<next>; rel="next"' } } : response;
}

function responseFor(path: string, state: ReconciliationState) {
  const url = new URL(path, "https://api.github.com");
  if (url.pathname.includes("/actions/") && state.actionsStatus !== 200) {
    return { status: state.actionsStatus, headers: {}, body: {} };
  }
  if (url.pathname.endsWith("/actions/runs")) {
    const items = state.visible.flatMap((id) => {
      const run = state.runs.get(id);
      return run?.head_sha === url.searchParams.get("head_sha") ? [run] : [];
    });
    return ok({ total_count: items.length, workflow_runs: items });
  }
  const exact = /\/runs\/(\d+)\/attempts\/(\d+)(\/jobs)?$/.exec(url.pathname);
  if (exact) {
    const run = state.runs.get(Number(exact[1]));
    if (!run) {
      return { status: 404, headers: {}, body: {} };
    }
    const old = run.head_sha === oldHead && state.head !== oldHead;
    if (exact[3] !== undefined) {
      return jobs(run, old && state.partialJobs, old && state.wrongJobIdentity);
    }
    if (old && state.changeHeadDuringOldRead !== null) {
      state.head = state.changeHeadDuringOldRead;
    }
    return old && state.detailStatus !== 200
      ? { status: state.detailStatus, headers: {}, body: {} }
      : ok({ ...run, ...(old ? state.detailPatch : {}) });
  }
  if (url.pathname.endsWith("/check-runs")) {
    return ok({ total_count: 0, check_runs: [] });
  }
  if (url.pathname.endsWith("/pulls/3")) {
    return ok({ ...pull, head: { ...pull.head, sha: state.head } });
  }
  return;
}

export function reconciliationScenario(count = 1) {
  const rows = [pr("open-3", 3, "OPEN", now)];
  const ids = Array.from({ length: count }, (_, index) => index + 40);
  const state: ReconciliationState = {
    head: oldHead,
    clock: Date.parse(now),
    visible: ids,
    runs: new Map(ids.map((id) => [id, providerRun(id)])),
    detailPatch: {},
    detailStatus: 200,
    partialJobs: false,
    wrongJobIdentity: false,
    changeHeadDuringOldRead: null,
    actionsStatus: 200,
  };
  const inventory = createReader({ open: rows });
  const graphql: typeof inventory.graphql = async (request) => {
    rows[0] = { ...rows[0]!, headRefOid: state.head };
    if (request.operation !== "repository-board-details") {
      return inventory.graphql(request);
    }
    return ok({
      data: {
        nodes: (request.variables.ids as string[]).map((id) => ({
          ...(details(id) as Record<string, unknown>),
          mergeQueueEntry: null,
          reviewThreads: { totalCount: 0, pageInfo: { hasNextPage: false }, nodes: [] },
          timelineItems: { pageInfo: { hasPreviousPage: false }, nodes: [] },
        })),
      },
    });
  };
  const api = fixture((request) => responseFor(request.path, state));
  const makeReader = (options: Partial<GitHubReaderOptions> = {}) =>
    createGitHubReader({
      transport: api.transport,
      graphql,
      now: () => new Date(state.clock).toISOString(),
      ...options,
    });
  let reader = makeReader();
  const read = async () => {
    state.clock += 30_000;
    return reader.repositoryBoard!({ repository, windowStart });
  };
  return {
    state,
    api,
    graphql,
    inventoryCalls: inventory.calls,
    restart(options: Partial<GitHubReaderOptions> = {}) {
      reader = makeReader(options);
    },
    read,
    push() {
      state.head = newHead;
      state.visible = [99];
      state.runs.set(99, providerRun(99, newHead));
    },
    completeOld(conclusion = "cancelled") {
      for (const id of ids) {
        const run = state.runs.get(id)!;
        state.runs.set(id, { ...run, status: "completed", conclusion, updated_at: iso(45_000) });
      }
    },
    async board() {
      const result = await read();
      assert.ok(result.ok);
      return {
        board: result.value,
        item: result.value.pullRequests[0]!,
        view: projectRepositoryBoardToInflight(result.value).prs[0]!,
      };
    },
  };
}

export function reconciledRequests(scenario: ReturnType<typeof reconciliationScenario>) {
  return scenario.api.calls.filter((call) => /\/runs\/(?:4\d)\/attempts\/1$/.test(call.path));
}
