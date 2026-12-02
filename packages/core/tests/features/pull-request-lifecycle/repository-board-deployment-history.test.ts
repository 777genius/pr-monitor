import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildInflightRows,
  projectRepositoryBoardToInflight,
  summarizeInflightRows,
  type RepositoryBoardShippingDeployment,
} from "../../../src/index.js";
import { generatedAt } from "./repository-board-fixtures.js";
import { deployedAt, inactiveShipping, shipping, shippingBoard } from "./shipping-fixture.js";

await test("an inactive successful deployment retains its completed span and marker without claiming live health", () => {
  const snapshot = projectRepositoryBoardToInflight(shippingBoard(inactiveShipping()));
  assert.ok(snapshot.prs[0]);
  const deploy = snapshot.prs[0].spans.find((span) => span.kind === "deploy");
  assert.equal(deploy?.outcome, "success");
  assert.equal(deploy.end, deployedAt);
  assert.equal(
    snapshot.prs[0].markers.find((marker) => marker.kind === "deployed")?.at,
    deployedAt,
  );
  const rows = buildInflightRows(snapshot, Date.parse(generatedAt));
  assert.equal(
    rows.every((row) => row.status.text === "Deployment completed"),
    true,
  );
  assert.equal(
    rows.some((row) => row.status.kind === "live"),
    false,
  );
  assert.equal(summarizeInflightRows(rows).lastDeploy, Date.parse(deployedAt));
});

await test("inactive alone, partial history and unrelated or invalid success times cannot invent a deployment outcome", () => {
  const source = shipping();
  const item = source.runs[1]!;
  const history = inactiveShipping().runs[1]!.deployments[0]!.statusHistory!;
  const invalidHistories: RepositoryBoardShippingDeployment["statusHistory"][] = [
    undefined,
    { ...history, coverage: "unavailable" },
    { ...history, coverage: "partial" },
    { ...history, items: history.items.filter((status) => status.state !== "success") },
    { ...history, items: history.items.map((status) => ({ ...status, environment: "staging" })) },
    { ...history, items: history.items.map((status) => ({ ...status, environment: null })) },
    ...["2026-11-30T10:12:00.000Z", "2026-11-30T11:01:00.000Z", "invalid"].map((createdAt) => ({
      ...history,
      items: history.items.map((status) => ({ ...status, createdAt })),
    })),
    {
      ...history,
      items: Array.from({ length: 21 }, (_, index) => ({
        ...history.items[1]!,
        id: `STATUS_${index}`,
      })),
    },
  ];
  for (const statusHistory of invalidHistories) {
    const snapshot = projectRepositoryBoardToInflight(
      shippingBoard({
        ...source,
        runs: [
          source.runs[0]!,
          {
            ...item,
            deployments: item.deployments.map((deployment) => ({
              ...deployment,
              state: "inactive",
              observedAt: "2026-11-30T11:00:00.000Z",
              ...(statusHistory === undefined ? {} : { statusHistory }),
            })),
          },
        ],
      }),
    );
    assert.equal(
      snapshot.prs[0]?.spans.some((span) => span.kind === "deploy"),
      false,
    );
    assert.equal(
      snapshot.prs[0].markers.some((marker) => marker.kind === "deployed"),
      false,
    );
  }
});

await test("inactive deployment history excludes successful reports from a previous job attempt", () => {
  const source = inactiveShipping();
  const item = source.runs[1]!;
  const completedAt = "2026-11-30T10:25:00.000Z";
  const snapshot = projectRepositoryBoardToInflight(
    shippingBoard({
      ...source,
      runs: [
        source.runs[0]!,
        {
          ...item,
          run: {
            ...item.run,
            attempt: 2,
            startedAt: "2026-11-30T10:20:00.000Z",
            url: "https://github.com/example/project/actions/runs/101/attempts/2",
            jobs: item.run.jobs.map((job, index) => ({
              ...job,
              startedAt: index === 0 ? "2026-11-30T10:20:00.000Z" : "2026-11-30T10:21:00.000Z",
              completedAt: index === 0 ? "2026-11-30T10:21:00.000Z" : "2026-11-30T10:24:00.000Z",
            })),
          },
          deployments: item.deployments.map((deployment) => ({
            ...deployment,
            statusHistory: {
              ...deployment.statusHistory!,
              items: [
                ...deployment.statusHistory!.items,
                {
                  id: "STATUS_RETRY_SUCCESS",
                  state: "success",
                  environment: "production",
                  createdAt: completedAt,
                },
              ],
            },
          })),
        },
      ],
    }),
  );
  assert.equal(snapshot.prs[0]?.spans.find((span) => span.kind === "deploy")?.end, completedAt);
  assert.equal(
    snapshot.prs[0].markers.find((marker) => marker.kind === "deployed")?.at,
    completedAt,
  );
});
