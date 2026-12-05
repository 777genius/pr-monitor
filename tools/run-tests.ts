import assert from "node:assert/strict";
import { globSync, mkdirSync, readdirSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

const files = globSync(".test-build/packages/*/tests/**/*.test.js")
  .map((file) => file.replaceAll("\\", "/"))
  .toSorted();
const expected = globSync(["packages/*/tests/**/*.test.ts", "packages/*/tests/**/*.test.tsx"])
  .map((file) => ".test-build/" + file.replaceAll("\\", "/").replace(/\.tsx?$/, ".js"))
  .toSorted();
assert.deepEqual(files, expected, "Compiled tests do not match source inventory. Run pnpm build.");
for (const name of ["core", "github", "react"]) {
  assert.ok(
    files.some((file) => file.replaceAll("\\", "/").includes(`/packages/${name}/tests/`)),
    `Missing compiled ${name} test inventory. Run pnpm build.`,
  );
}
// Link canonical package roots individually: an outer junction can resolve nested
// relative pnpm links against the compiled test tree instead of the workspace.
function linkReactModules(source: string, target: string): void {
  for (const name of readdirSync(source)) {
    if (name.startsWith(".")) {
      continue;
    }
    const from = resolve(source, name);
    const to = resolve(target, name);
    if (name.startsWith("@")) {
      mkdirSync(to);
      for (const scoped of readdirSync(from)) {
        symlinkSync(realpathSync.native(resolve(from, scoped)), resolve(to, scoped), "junction");
      }
    } else {
      symlinkSync(realpathSync.native(from), to, "junction");
    }
  }
}

// Only this new directory and its generated links are removed after the tests.
const reactModules = resolve(".test-build/packages/react/node_modules");
mkdirSync(reactModules);
try {
  linkReactModules(resolve("packages/react/node_modules"), reactModules);
  const result = spawnSync(process.execPath, ["--test", ...files], {
    stdio: "inherit",
    timeout: 180000,
  });
  assert.equal(result.error, undefined, "Native test process failed.");
  assert.equal(result.status, 0, "Native tests failed or were terminated.");
} finally {
  rmSync(reactModules, { recursive: true, force: true });
}
