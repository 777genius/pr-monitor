import assert from "node:assert/strict";
import { test } from "node:test";
import { buildInflightRows, projectRepositoryBoardToInflight } from "@pr-monitor/core";
import { now } from "./board-fixture.js";
import {
  workflowFileReader,
  workflowRevision,
  type WorkflowFileNode,
} from "./workflow-run-file-fixture.js";

await test("raw PR execution-file evidence supplies its actual DAG and comparable history across merge-ref revisions", async () => {
  const source = workflowFileReader({ history: true });
  const result = await source.read();
  assert.ok(result.ok);
  const run = result.value.pullRequests[0]?.ci?.runs[0];
  assert.ok(run?.definition);
  assert.equal(run.definition.commitSha, workflowRevision(40));
  assert.notEqual(run.definition.commitSha, run.headSha);
  assert.equal(run.definition.runBinding?.runId, run.id);
  assert.equal(run.definition.runBinding.headSha, run.headSha);
  assert.equal(result.value.stageHistory?.runs.length, 2);
  const snapshot = projectRepositoryBoardToInflight(result.value);
  const span = snapshot.prs[0]?.spans[0];
  assert.ok(span);
  assert.deepEqual(
    span.workflow?.map((job) => [job.id, job.needs]),
    [
      ["build", []],
      ["tests", ["build"]],
    ],
  );
  assert.deepEqual(span.jobHistory?.["checks:Tests"], [540, 540]);
  assert.equal(span.stageHistory?.sampleCount, 2);
  assert.ok((span.calibration?.sampleCount ?? 0) > 0);
  assert.ok(
    buildInflightRows(snapshot, Date.parse(now))[0]!.forecast.segments[0]!.end >
      Date.parse(now) + 60_000,
  );
  assert.equal(
    source.graphCalls.filter((call) => call.operation === "repository-board-workflow-files").length,
    3,
  );
  assert.ok(
    source.calls
      .filter((call) => call.path.includes("/contents/"))
      .every((call) => !call.path.endsWith(source.current.head_sha)),
  );
});

await test("null, mutable, unreadable and foreign workflow files stay unknown without a contents read", async () => {
  const variants: Array<(node: WorkflowFileNode) => unknown> = [
    (node) => ({ ...node, file: null }),
    (node) => ({
      ...node,
      file: {
        ...node.file,
        repositoryFileUrl: node.file.repositoryFileUrl.replace(workflowRevision(40), "main"),
      },
    }),
    (node) => ({
      ...node,
      file: {
        ...node.file,
        repositoryFileUrl: node.file.repositoryFileUrl.replace(
          "example/project",
          "another/project",
        ),
      },
    }),
    (node) => ({ ...node, file: { ...node.file, viewerCanReadRepository: false } }),
  ];
  for (const changeNode of variants) {
    const source = workflowFileReader({ changeNode });
    const result = await source.read();
    assert.ok(result.ok);
    assert.equal(result.value.pullRequests[0]?.ci?.runs[0]?.definition, undefined);
    assert.ok(!source.calls.some((call) => call.path.includes("/contents/")));
    const span = projectRepositoryBoardToInflight(result.value).prs[0]?.spans[0];
    assert.equal(span?.workflow, null);
    assert.equal(span.calibration?.state, "uncalibrated");
  }
});

await test("workflow file proof rejects another execution, attempt, workflow, repository or head", async () => {
  const variants: Array<(node: WorkflowFileNode) => unknown> = [
    (node) => ({ ...node, url: "https://github.com/example/project/actions/runs/999" }),
    (node) => ({ ...node, runAttempt: 2 }),
    (node) => ({ ...node, workflow: { databaseId: 999 } }),
    (node) => ({
      ...node,
      checkSuite: {
        ...node.checkSuite,
        repository: { ...node.checkSuite.repository, id: "other" },
      },
    }),
    (node) => ({ ...node, checkSuite: { ...node.checkSuite, commit: { oid: "f".repeat(40) } } }),
    (node) => ({ ...node, file: { ...node.file, run: { ...node.file.run, id: "another-run" } } }),
  ];
  for (const changeNode of variants) {
    const source = workflowFileReader({ changeNode });
    const result = await source.read();
    assert.ok(result.ok);
    assert.equal(result.value.pullRequests[0]?.ci?.runs[0]?.definition, undefined);
    assert.ok(result.value.issues.some((issue) => issue.code === "invalid_response"));
    assert.ok(!source.calls.some((call) => call.path.includes("/contents/")));
  }
});

await test("workflow run IDs beyond GraphQL Int bind through the exact node and canonical run URL", async () => {
  const runId = 46_747_209_681;
  const source = workflowFileReader({ currentId: runId });
  const result = await source.read();
  assert.ok(result.ok);
  const run = result.value.pullRequests[0]?.ci?.runs[0];
  assert.equal(run?.id, runId);
  assert.equal(run.definition?.runBinding?.runId, runId);
  assert.equal(run.definition.commitSha, workflowRevision(runId));
  assert.ok(projectRepositoryBoardToInflight(result.value).prs[0]?.spans[0]?.workflow);
});

await test("workflow proofs share the board budget and cannot consume reserved queue fences", async () => {
  const source = workflowFileReader({ limits: { maxBoardGraphQLCalls: 5 } });
  const result = await source.read();
  assert.ok(result.ok);
  assert.ok(source.graphCalls.length <= 5);
  assert.ok(
    !source.graphCalls.some((call) => call.operation === "repository-board-workflow-files"),
  );
  assert.equal(result.value.pullRequests[0]?.ci?.runs[0]?.definition, undefined);
  assert.ok(result.value.issues.some((issue) => issue.code === "truncated"));
});

await test("workflow proof authorization failures reject the board instead of publishing cached evidence", async () => {
  const source = workflowFileReader({ proofResponse: { status: 401, headers: {}, body: null } });
  const result = await source.read();
  assert.ok(!result.ok);
  assert.equal(result.error.kind, "unauthorized");
});
