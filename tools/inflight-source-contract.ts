import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

export const SOURCE_LOCK = "upstream/inflight/source-lock.json";
export const SOURCE_PATCH = "upstream/inflight/adaptations.patch";
export const IMPORT_ROOTS = [
  "packages/core/src/features/pull-request-lifecycle/application/inflight",
  "packages/react/src/features/inflight",
  "packages/react/styles/inflight",
  "packages/react/assets/inflight",
];
const ASSET_BUILDER = "packages/react/scripts/copy-assets.mjs";

export interface SourceEntry {
  target: string;
  source: string | null;
  blob: string | null;
  sha256: string;
}
export interface SourceLock {
  schema: 1;
  sourceRepository: string;
  sourceRef: string;
  patchSha256: string;
  files: SourceEntry[];
}
interface SourceManifest {
  sourceRepository: string;
  sourceRef: string;
  sourceFiles: { path: string; sha: string; target?: string }[];
  presentationFiles: { path: string; sha: string }[];
}

export const sha256 = (bytes: Uint8Array): string =>
  createHash("sha256").update(bytes).digest("hex");
export const gitBlob = (bytes: Uint8Array): string =>
  createHash("sha1").update(`blob ${bytes.byteLength}\0`).update(bytes).digest("hex");

export function relativeSourcePath(value: string): string {
  assert(/^[a-zA-Z0-9_./-]+$/.test(value), "Invalid source path");
  assert(!path.isAbsolute(value) && !value.split("/").includes(".."), "Source path escapes root");
  return value;
}

async function filesBelow(root: string, folder: string): Promise<string[]> {
  const entries = await readdir(path.join(root, folder), { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const name = `${folder}/${entry.name}`;
    assert(entry.isFile() || entry.isDirectory(), "Imported source must not contain symlinks");
    files.push(...(entry.isDirectory() ? await filesBelow(root, name) : [name]));
  }
  return files;
}

export async function importedFiles(root: string): Promise<string[]> {
  const files = (await Promise.all(IMPORT_ROOTS.map((folder) => filesBelow(root, folder)))).flat();
  return [...files, ASSET_BUILDER].toSorted();
}

function presentationTarget(source: string): string {
  const root = "packages/react/";
  if (source === "src/App.tsx") {
    return `${root}src/features/inflight/InflightBoard.tsx`;
  }
  if (source === "src/index.css") {
    return `${root}styles/inflight/inflight-base.css`;
  }
  if (source.startsWith("public/")) {
    return `${root}assets/inflight/${path.posix.basename(source)}`;
  }
  if (source.endsWith(".css")) {
    return `${root}styles/inflight/${source.slice(4)}`;
  }
  return `${root}src/features/inflight/${source.slice(4)}`;
}

function addOrigin(
  origins: Map<string, { source: string; blob: string }>,
  target: string,
  source: { path: string; sha: string },
): void {
  relativeSourcePath(target);
  relativeSourcePath(source.path);
  assert(/^[a-f0-9]{40}$/.test(source.sha), "Invalid upstream blob hash");
  const value = { source: source.path, blob: source.sha };
  const previous = origins.get(target);
  if (previous) {
    assert.deepEqual(previous, value, `Conflicting upstream source mapping: ${target}`);
  }
  origins.set(target, value);
}

export async function sourceOrigins(root: string) {
  const core = JSON.parse(
    await readFile(path.join(root, "packages/core/INFLIGHT_SOURCE_MANIFEST.json"), "utf8"),
  ) as SourceManifest;
  const react = JSON.parse(
    await readFile(path.join(root, "packages/react/INFLIGHT_SOURCE_MANIFEST.json"), "utf8"),
  ) as SourceManifest;
  assert.equal(
    core.sourceRef,
    react.sourceRef,
    "Imported packages must share the upstream revision",
  );
  assert.equal(core.sourceRepository, react.sourceRepository);
  assert(/^[a-f0-9]{40}$/.test(core.sourceRef), "Source ref must be an immutable commit");
  const origins = new Map<string, { source: string; blob: string }>();
  for (const file of core.sourceFiles) {
    addOrigin(origins, file.target ?? `${IMPORT_ROOTS[0]}/upstream/${file.path}`, file);
  }
  // React declares the shared Core engine provenance as well; its implementations
  // live only under Core. Presentation files include the small React re-export adapters.
  for (const file of react.sourceFiles) {
    assert(
      core.sourceFiles.some((entry) => entry.path === file.path && entry.sha === file.sha),
      `React engine provenance differs from Core: ${file.path}`,
    );
  }
  for (const file of react.presentationFiles) {
    addOrigin(origins, presentationTarget(file.path), file);
  }
  return { sourceRepository: core.sourceRepository, sourceRef: core.sourceRef, origins };
}

export async function readSourceLock(root: string): Promise<SourceLock> {
  const lock = JSON.parse(await readFile(path.join(root, SOURCE_LOCK), "utf8")) as SourceLock;
  assert.equal(lock.schema, 1);
  assert(/^[a-f0-9]{40}$/.test(lock.sourceRef), "Source ref must be an immutable commit");
  assert.equal(new Set(lock.files.map((file) => file.target)).size, lock.files.length);
  for (const file of lock.files) {
    relativeSourcePath(file.target);
    assert(/^[a-f0-9]{64}$/.test(file.sha256), "Invalid adapted source hash");
    if (file.source !== null) {
      relativeSourcePath(file.source);
      assert(file.blob !== null && /^[a-f0-9]{40}$/.test(file.blob), "Invalid upstream blob hash");
    } else {
      assert.equal(file.blob, null);
    }
  }
  const patch = await readFile(path.join(root, SOURCE_PATCH));
  assert.equal(sha256(patch), lock.patchSha256, "Inflight adaptation patch was modified");
  return lock;
}

export async function verifyImportedSources(root: string, lock: SourceLock): Promise<void> {
  assert.deepEqual(
    await importedFiles(root),
    lock.files.map((file) => file.target).toSorted(),
    "Imported source inventory changed; record the reviewed adaptation",
  );
  const origin = await sourceOrigins(root);
  const targets = new Set(lock.files.map((file) => file.target));
  for (const target of origin.origins.keys()) {
    assert(targets.has(target), `Mapped upstream target is missing: ${target}`);
  }
  assert.equal(lock.sourceRef, origin.sourceRef);
  assert.equal(lock.sourceRepository, origin.sourceRepository);
  for (const file of lock.files) {
    const expected = origin.origins.get(file.target);
    assert.equal(file.source, expected?.source ?? null, `Source mapping changed: ${file.target}`);
    assert.equal(file.blob, expected?.blob ?? null, `Source blob changed: ${file.target}`);
    assert.equal(
      sha256(await readFile(path.join(root, file.target))),
      file.sha256,
      `Adapted source changed: ${file.target}`,
    );
  }
}
