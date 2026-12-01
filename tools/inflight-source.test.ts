import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import {
  gitBlob,
  readSourceLock,
  sha256,
  SOURCE_LOCK,
  SOURCE_PATCH,
  verifyImportedSources,
} from "./inflight-source-contract.ts";
import { recordSources, replaySources } from "./inflight-source-replay.ts";

const CORE_MODEL =
  "packages/core/src/features/pull-request-lifecycle/application/inflight/upstream/src/model.ts";

async function put(root: string, name: string, text: string): Promise<void> {
  await mkdir(path.dirname(path.join(root, name)), { recursive: true });
  await writeFile(path.join(root, name), text);
}
function git(root: string, args: string[]): string {
  return execFileSync("git", ["-c", "core.autocrlf=false", "-C", root, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}
function commit(root: string): string {
  git(root, ["add", "."]);
  git(root, [
    "-c",
    "user.name=TEST",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "--quiet",
    "-m",
    "TEST source",
  ]);
  return git(root, ["rev-parse", "HEAD"]);
}

async function fixture() {
  const parent = await mkdtemp(path.join(tmpdir(), "pr-monitor-source-fixture-"));
  const root = path.join(parent, "consumer");
  const source = path.join(parent, "source");
  await put(source, "src/model.ts", "export const sample = 1;\n");
  git(source, ["init", "--quiet", "--object-format=sha1"]);
  const sourceRef = commit(source);
  const manifest = {
    sourceRepository: "https://github.com/example/test-fixture",
    sourceRef,
    sourceFiles: [
      { path: "src/model.ts", sha: gitBlob(Buffer.from("export const sample = 1;\n")) },
    ],
    presentationFiles: [],
  };
  await put(root, "packages/core/INFLIGHT_SOURCE_MANIFEST.json", JSON.stringify(manifest));
  await put(
    root,
    "packages/react/INFLIGHT_SOURCE_MANIFEST.json",
    JSON.stringify({ ...manifest, sourceFiles: [] }),
  );
  await put(root, CORE_MODEL, "export const sample = 2;\n");
  await put(
    root,
    "packages/react/src/features/inflight/fixture.ts",
    "export const component = 1;\n",
  );
  await put(
    root,
    "packages/react/styles/inflight/fixture.css",
    ".inflight-board { color: green; }\n",
  );
  await put(root, "packages/react/assets/inflight/fixture.txt", "TEST asset\n");
  await put(root, "packages/react/scripts/copy-assets.mjs", "// TEST asset builder\n");
  return { parent, root, source, cleanup: () => rm(parent, { recursive: true, force: true }) };
}

await test("source recording and two fresh replays are byte-reproducible", async () => {
  const f = await fixture();
  try {
    const first = await recordSources(f.root, f.source);
    const patch = await readFile(path.join(f.root, SOURCE_PATCH));
    const second = await recordSources(f.root, f.source);
    assert.deepEqual(second, first);
    assert.equal(sha256(await readFile(path.join(f.root, SOURCE_PATCH))), sha256(patch));
    await verifyImportedSources(f.root, await readSourceLock(f.root));
    for (const name of ["one", "two"]) {
      await replaySources(f.root, f.source, path.join(f.parent, name), first);
      assert.equal(
        await readFile(path.join(f.parent, name, CORE_MODEL), "utf8"),
        "export const sample = 2;\n",
      );
    }
  } finally {
    await f.cleanup();
  }
});

await test("adapted-source and patch tampering fail their separate integrity checks", async () => {
  const f = await fixture();
  try {
    const lock = await recordSources(f.root, f.source);
    await put(f.root, CORE_MODEL, "export const sample = 999;\n");
    await assert.rejects(verifyImportedSources(f.root, lock), /Adapted source changed/);
    await put(f.root, SOURCE_PATCH, "tampered patch\n");
    await assert.rejects(readSourceLock(f.root), /adaptation patch was modified/);
  } finally {
    await f.cleanup();
  }
});

await test("a changed upstream blob or conflicting patch cannot silently update the import", async () => {
  const f = await fixture();
  try {
    const lock = await recordSources(f.root, f.source);
    await put(f.source, "src/model.ts", "export const renamed = 3;\n");
    const changed = { ...lock, sourceRef: commit(f.source) };
    await assert.rejects(
      replaySources(f.root, f.source, path.join(f.parent, "bad-blob"), changed),
      /Pinned upstream content differs/,
    );
    const expectedBlob = gitBlob(Buffer.from("export const renamed = 3;\n"));
    changed.files = changed.files.map((file) =>
      file.source === "src/model.ts" ? { ...file, blob: expectedBlob } : file,
    );
    await assert.rejects(
      replaySources(f.root, f.source, path.join(f.parent, "conflict"), changed),
      /git .*apply/,
    );
  } finally {
    await f.cleanup();
  }
});

await test("a prior source receipt reconstructs its prior bytes without changing the current checkout", async () => {
  const f = await fixture();
  try {
    const previous = await recordSources(f.root, f.source);
    const patch = await readFile(path.join(f.root, SOURCE_PATCH));
    await put(f.root, CORE_MODEL, "export const sample = 3;\n");
    const next = await recordSources(f.root, f.source);
    assert.notEqual(next.patchSha256, previous.patchSha256);
    await writeFile(path.join(f.root, SOURCE_PATCH), patch);
    await put(f.root, SOURCE_LOCK, JSON.stringify(previous));
    const restored = path.join(f.parent, "rollback");
    await replaySources(f.root, f.source, restored, await readSourceLock(f.root));
    assert.equal(
      await readFile(path.join(restored, CORE_MODEL), "utf8"),
      "export const sample = 2;\n",
    );
    assert.equal(
      await readFile(path.join(f.root, CORE_MODEL), "utf8"),
      "export const sample = 3;\n",
    );
  } finally {
    await f.cleanup();
  }
});
