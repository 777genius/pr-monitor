import assert from "node:assert/strict";
import { globSync, symlinkSync, unlinkSync } from "node:fs";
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
// Compiled React SSR tests must resolve the package's own pnpm dependencies.
// The junction lives only in compiler output, never in a source or packed tree.
const reactModules = resolve(".test-build/packages/react/node_modules");
symlinkSync(resolve("packages/react/node_modules"), reactModules, "junction");
try {
  const result = spawnSync(process.execPath, ["--test", ...files], {
    stdio: "inherit",
    timeout: 180000,
  });
  assert.equal(result.error, undefined, "Native test process failed.");
  assert.equal(result.status, 0, "Native tests failed or were terminated.");
} finally {
  unlinkSync(reactModules);
}
