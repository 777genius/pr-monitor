import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { readSourceLock, verifyImportedSources } from "./inflight-source-contract.ts";
import { recordSources, replaySources } from "./inflight-source-replay.ts";

const [mode = "--verify", source, destination] = process.argv.slice(2);
assert(
  mode === "--verify" || mode === "--record" || mode === "--sync",
  "Use --verify [source], --record source, or --sync source empty-output",
);
assert(process.argv.length <= (mode === "--sync" ? 5 : 4), "Unexpected source tool arguments");
const root = process.cwd();
if (mode === "--record") {
  assert(source !== undefined, "Recording requires the pinned upstream checkout");
  await recordSources(root, path.resolve(source));
}
const lock = await readSourceLock(root);
await verifyImportedSources(root, lock);
if (mode === "--sync") {
  assert(
    source !== undefined && destination !== undefined,
    "Sync requires source and empty output directories",
  );
  await replaySources(root, path.resolve(source), path.resolve(destination), lock);
} else if (source !== undefined) {
  const temporary = await mkdtemp(path.join(tmpdir(), "pr-monitor-inflight-replay-"));
  try {
    await replaySources(root, path.resolve(source), temporary, lock);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}
process.stdout.write(
  `Inflight source ${mode.slice(2)} passed: ${lock.sourceRef}, ${lock.files.length} files.\n`,
);
