import assert from "node:assert/strict";
import { cp, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { checkModule } from "./architecture.ts";
import { parseModuleProfile, profilePath, readModuleProfile } from "./module-profile.ts";

const core = (await readModuleProfile()).find((module) => module.id === "core");
assert.ok(core);
const feature = "packages/core/src/features/pull-request-lifecycle";
const goodFiles = {
  "packages/core/src/index.ts":
    "export { readValue } from './features/pull-request-lifecycle/index.js';\n",
  [`${feature}/index.ts`]: "export { readValue } from './application/use-cases/read-value.js';\n",
  [`${feature}/domain/value.ts`]: "export const value = 1;\n",
  [`${feature}/application/use-cases/read-value.ts`]:
    "import { value } from '../../domain/value.js';\nexport function readValue() { return value; }\n",
};

async function fixture(extra: Record<string, string>) {
  const root = await mkdtemp(join(tmpdir(), "pr-monitor-architecture-"));
  await mkdir(join(root, "packages/core/tests/features"), { recursive: true });
  for (const [path, source] of Object.entries({ ...goodFiles, ...extra })) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), source);
  }
  return root;
}

await test("installed FMS accepts a real independent feature fixture", async () => {
  const root = await fixture({});
  try {
    assert.equal(await checkModule(root, core), 4);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

await test("the consumer gate rejects a new unowned feature", async () => {
  const root = await fixture({
    "packages/core/src/features/hidden/domain/value.ts": "export const hidden = true;",
  });
  try {
    await assert.rejects(checkModule(root, core));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

await test("the consumer gate rejects framework imports in pure core", async () => {
  const root = await fixture({
    [`${feature}/domain/value.ts`]:
      "import { createElement } from 'react';\nexport const value = createElement;\n",
  });
  try {
    await assert.rejects(checkModule(root, core), /Core must have no external/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

await test("the consumer gate rejects a domain-to-application edge", async () => {
  const root = await fixture({
    [`${feature}/domain/value.ts`]:
      "import { readValue } from '../application/use-cases/read-value.js';\nexport const value = readValue;\n",
  });
  try {
    await assert.rejects(checkModule(root, core), /layer-direction/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

await test("standard and CMS pins cannot drift silently", async () => {
  const source = await readFile(profilePath, "utf8");
  assert.throws(() =>
    parseModuleProfile(
      JSON.parse(source.replace("e5bed69b096949346b9c2ffeed24850f86abd406", "0".repeat(40))),
    ),
  );
  assert.throws(() => parseModuleProfile(JSON.parse(source.replace('"v1.1"', '"v1"'))));
});

await test("CMS rejects a feature module removed from its own static group", async () => {
  const github = (await readModuleProfile()).find((module) => module.id === "github");
  assert.ok(github);
  const root = await mkdtemp(join(tmpdir(), "pr-monitor-cms-"));
  try {
    await cp(github.sourceRoot, join(root, github.sourceRoot), { recursive: true });
    await mkdir(join(root, github.testFeaturesRoot), { recursive: true });
    await writeFile(
      join(
        root,
        github.sourceRoot,
        "features/github-pull-requests/composition/github-pull-requests.group.ts",
      ),
      "export const githubGroup = {};\n",
    );
    await assert.rejects(checkModule(root, github), /orphan-module/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
