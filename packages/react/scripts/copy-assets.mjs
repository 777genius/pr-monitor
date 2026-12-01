import assert from "node:assert/strict";
import { cp, mkdir, readdir, readFile } from "node:fs/promises";
import { extname, join, relative, resolve } from "node:path";

const source = resolve("src/features/inflight");
const destination = resolve("dist/features/inflight");
const allowed = new Set([".css", ".woff2", ".png", ".svg", ".txt"]);

async function copy(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      await copy(path);
      continue;
    }
    if (!allowed.has(extname(entry.name))) continue;
    const target = join(destination, relative(source, path));
    await mkdir(join(target, ".."), { recursive: true });
    await cp(path, target);
  }
}

// Compare the embedded mark against the exact installed dependency on every build.
const svg = await readFile(new URL(import.meta.resolve("simple-icons/icons/claudecode.svg")), "utf8");
const { CLAUDE_CODE_PATH } = await import("../dist/features/inflight/lib/claude-code-mark.js");
assert.equal(/\sd="([^"]+)"/.exec(svg)?.[1], CLAUDE_CODE_PATH, "Claude Code mark no longer matches pinned Simple Icons.");
await copy(source);
