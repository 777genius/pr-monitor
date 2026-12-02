import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parse, stringify } from "yaml";

const manager = process.env.npm_execpath;
assert.ok(typeof manager === "string", "Run packed qualification through the pinned pnpm script.");
const artifactRoot = resolve("artifacts/packages");
await mkdir(artifactRoot, { recursive: true });

function run(arguments_: readonly string[], cwd: string, timeout = 180000): void {
  const result = spawnSync(process.execPath, arguments_, { cwd, encoding: "utf8", timeout });
  assert.equal(result.error, undefined, "Child process failed.");
  assert.equal(result.status, 0, result.stdout + result.stderr);
}

for (const name of ["core", "github", "react"]) {
  run([manager, "pack", "--pack-destination", artifactRoot], resolve(`packages/${name}`));
}
const fixture = await mkdtemp(join(tmpdir(), "pr-monitor-packed-"));
try {
  const workspace: unknown = parse(await readFile("pnpm-workspace.yaml", "utf8"));
  assert.ok(typeof workspace === "object" && workspace !== null && "catalog" in workspace);
  const catalog = workspace.catalog;
  assert.ok(
    typeof catalog === "object" && catalog !== null && "react" in catalog && "react-dom" in catalog,
  );
  assert.ok(typeof catalog.react === "string" && typeof catalog["react-dom"] === "string");
  const dependencies: Record<string, string> = {
    react: catalog.react,
    "react-dom": catalog["react-dom"],
  };
  for (const name of ["core", "github", "react"]) {
    const manifest = JSON.parse(await readFile(`packages/${name}/package.json`, "utf8")) as {
      version: string;
    };
    dependencies[`@pr-monitor/${name}`] =
      "file:" + join(artifactRoot, `pr-monitor-${name}-${manifest.version}.tgz`);
  }
  await writeFile(
    join(fixture, "package.json"),
    JSON.stringify({
      private: true,
      type: "module",
      dependencies,
      // Match Desktop's independent Tailwind major: HeroUI must resolve the library's own v4.
      devDependencies: { tailwindcss: "3.4.19" },
    }),
  );
  await writeFile(
    join(fixture, "pnpm-workspace.yaml"),
    stringify({
      overrides: Object.fromEntries(
        Object.entries(dependencies).filter(([name]) => name.startsWith("@pr-monitor/")),
      ),
    }),
  );
  run([manager, "install", "--ignore-scripts", "--config.strict-peer-dependencies=true"], fixture);
  await copyFile(".test-build/tools/packed-consumer.js", join(fixture, "packed-consumer.js"));
  run([join(fixture, "packed-consumer.js")], fixture);
  console.log("Packed public entrypoints passed in a clean installation.");
} finally {
  await rm(fixture, { recursive: true, force: true });
}
