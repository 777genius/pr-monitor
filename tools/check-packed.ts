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
  run(
    [
      "--input-type=module",
      "-e",
      String.raw`
import assert from "node:assert/strict";
import { InflightBoard } from "@pr-monitor/react/inflight";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

assert.equal(typeof document, "undefined");
const at = "2026-11-30T12:00:00.000Z";
const snapshot = {
  generatedAt: at,
  windowStart: "2026-11-29T06:00:00.000Z",
  repo: "example/repo",
  prs: [],
  sessions: [],
  medians: { checks: 900, queue: 0, verify: 0, deploy: 0 },
  p90: { checks: 1800, queue: 0, verify: 0, deploy: 0 },
  workflow: [],
  jobDurations: {},
  etaFactor: { checks: 1, queue: 1 },
  etaBand: { checks: 0, queue: 0 },
  sources: { githubAt: at, localAt: "", githubError: null },
  accuracy: { checks: null, live: null },
  registry: { builds: {}, live: [], readAt: at },
};
const markup = renderToStaticMarkup(
  createElement(InflightBoard, {
    snapshot,
    projectKey: "ssr-board",
    clock: Date.parse(at),
    isActive: false,
    refresh: null,
    onRefresh: () => {
      assert.fail("Server rendering must not refresh provider data.");
    },
    onOpenUrl: () => {
      assert.fail("Server rendering must not navigate.");
    },
  }),
);
assert.match(markup, /class="inflight-board"/);
assert.match(markup, /data-theme="dark"/);
assert.match(markup, /class="topbar"/);
assert.match(markup, /Display/);
assert.match(markup, /aria-label="Zoom out"/);
assert.match(markup, /aria-label="Zoom in"/);
assert.doesNotMatch(markup, /role="tooltip"|boundaryElement|\[object HTMLElement\]/);
`,
    ],
    fixture,
  );
  console.log("Packed public entrypoints and Inflight SSR passed in a clean installation.");
} finally {
  await rm(fixture, { recursive: true, force: true });
}
