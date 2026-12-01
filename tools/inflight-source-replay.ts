import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  gitBlob,
  importedFiles,
  relativeSourcePath,
  sha256,
  sourceOrigins,
  SOURCE_LOCK,
  SOURCE_PATCH,
  type SourceLock,
} from "./inflight-source-contract.ts";

function git(directory: string, args: string[]): Buffer {
  return execFileSync("git", ["-c", "core.autocrlf=false", "-C", directory, ...args], {
    maxBuffer: 16 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

async function writeTarget(root: string, target: string, content: Uint8Array): Promise<void> {
  const name = path.join(root, relativeSourcePath(target));
  await mkdir(path.dirname(name), { recursive: true });
  await writeFile(name, content);
}

async function writeBaseline(source: string, destination: string, lock: SourceLock): Promise<void> {
  assert.equal(
    git(source, ["rev-parse", `${lock.sourceRef}^{commit}`])
      .toString()
      .trim(),
    lock.sourceRef,
  );
  for (const file of lock.files) {
    if (file.source === null) {
      continue;
    }
    const content = git(source, ["show", `${lock.sourceRef}:${relativeSourcePath(file.source)}`]);
    assert.equal(gitBlob(content), file.blob, `Pinned upstream content differs: ${file.source}`);
    await writeTarget(destination, file.target, content);
  }
}

/** Reconstruct only into a new empty directory. The working checkout is never overwritten. */
export async function replaySources(
  root: string,
  source: string,
  destination: string,
  lock: SourceLock,
): Promise<void> {
  await mkdir(destination, { recursive: true });
  assert.equal(
    (await readdir(destination)).length,
    0,
    "Source replay requires an empty output directory",
  );
  await writeBaseline(source, destination, lock);
  git(destination, ["init", "--quiet"]);
  git(destination, ["add", "."]);
  const patch = path.resolve(root, SOURCE_PATCH);
  assert.equal(
    sha256(await readFile(patch)),
    lock.patchSha256,
    "Inflight adaptation patch was modified",
  );
  git(destination, ["apply", "--check", "--index", "--whitespace=nowarn", patch]);
  git(destination, ["apply", "--index", "--whitespace=nowarn", patch]);
  const reconstructed = git(destination, ["ls-files", "-z"])
    .toString()
    .split("\0")
    .filter((name) => name.length > 0)
    .toSorted();
  assert.deepEqual(
    reconstructed,
    lock.files.map((file) => file.target).toSorted(),
    "Replay produced an unexpected source inventory",
  );
  for (const file of lock.files) {
    assert.equal(
      sha256(await readFile(path.join(destination, file.target))),
      file.sha256,
      `Replay differs: ${file.target}`,
    );
  }
  await rm(path.join(destination, ".git"), { recursive: true, force: true });
}

export async function recordSources(root: string, source: string): Promise<SourceLock> {
  const original = await sourceOrigins(root);
  const files = await Promise.all(
    (await importedFiles(root)).map(async (target) => ({
      target,
      source: original.origins.get(target)?.source ?? null,
      blob: original.origins.get(target)?.blob ?? null,
      sha256: sha256(await readFile(path.join(root, target))),
    })),
  );
  const lock: SourceLock = {
    schema: 1,
    sourceRepository: original.sourceRepository,
    sourceRef: original.sourceRef,
    patchSha256: "",
    files,
  };
  const temporary = await mkdtemp(path.join(tmpdir(), "pr-monitor-inflight-source-"));
  try {
    await writeBaseline(source, temporary, lock);
    git(temporary, ["init", "--quiet"]);
    git(temporary, ["add", "."]);
    for (const file of files) {
      await writeTarget(temporary, file.target, await readFile(path.join(root, file.target)));
    }
    git(temporary, ["add", "--intent-to-add", "."]);
    const patch = git(temporary, [
      "diff",
      "--binary",
      "--full-index",
      "--no-ext-diff",
      "--no-color",
      "--",
      ".",
    ]);
    lock.patchSha256 = sha256(patch);
    await writeTarget(root, SOURCE_PATCH, patch);
    await writeTarget(root, SOURCE_LOCK, Buffer.from(JSON.stringify(lock, null, 2) + "\n"));
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
  return lock;
}
