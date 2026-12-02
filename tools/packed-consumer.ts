import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { elapsedMs, formatDuration, projectRepositoryBoardToInflight } from "@pr-monitor/core";
import { createGitHubReader, parseGitHubRemote } from "@pr-monitor/github";
import { githubGroup } from "@pr-monitor/github/module";
import { PullRequestList } from "@pr-monitor/react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

assert.deepEqual(parseGitHubRemote("git@github.com:example/repository.git"), {
  provider: "github",
  owner: "example",
  repo: "repository",
});
assert.equal(formatDuration(elapsedMs("2026-11-28T00:00:00Z", "2026-11-28T00:02:03Z")), "2m 3s");
const reader = createGitHubReader({
  transport: async () => ({ status: 200, headers: {}, body: [] }),
});
const result = await reader.list({
  repository: { provider: "github", owner: "example", repo: "repository" },
});
assert.equal(result.ok, true);
assert.equal(typeof githubGroup, "object");
const html = renderToStaticMarkup(
  createElement(PullRequestList, { items: [], onSelect: () => {} }),
);
assert.match(html, /No open pull requests/);
assert.equal(typeof projectRepositoryBoardToInflight, "function");
// The board is a browser entrypoint: resolve its actual installed export and verify its assets.
const boardEntry = new URL(import.meta.resolve("@pr-monitor/react/inflight"));
const hostTailwindPath = createRequire(import.meta.url).resolve("tailwindcss/package.json");
const boardTailwindPath = createRequire(boardEntry).resolve("tailwindcss/package.json");
const hostTailwind = JSON.parse(await readFile(hostTailwindPath, "utf8")) as { version: string };
const boardTailwind = JSON.parse(await readFile(boardTailwindPath, "utf8")) as { version: string };
assert.equal(hostTailwind.version, "3.4.19", "The host must retain its own Tailwind version.");
assert.match(boardTailwind.version, /^4\./, "HeroUI requires the library's own Tailwind v4.");
assert.notEqual(hostTailwindPath, boardTailwindPath);
const boardCssEntry = new URL(import.meta.resolve("@pr-monitor/react/inflight.css"));
const boardCssInfo = await stat(boardCssEntry);
assert.ok(boardCssInfo.isFile() && boardCssInfo.size > 0, "Missing exported Inflight stylesheet.");
const boardCss = await readFile(boardCssEntry, "utf8");
assert.match(boardCss, /^@import "\.\/heroui-scoped\.css";/);
const scopedHeroCss = await readFile(new URL("./heroui-scoped.css", boardEntry), "utf8");
assert.match(scopedHeroCss, /@scope\s*\(\.inflight-board\)/);
assert.doesNotMatch(
  scopedHeroCss,
  /@(import|apply|theme|utility|variant)\b/,
  "Consumer CSS must not require a Tailwind build.",
);
assert.doesNotMatch(
  scopedHeroCss,
  /--tw-/,
  "The board must not change the host's Tailwind property registrations.",
);
assert.match(scopedHeroCss, /@layer inflight-heroui-theme\b/);
assert.match(scopedHeroCss, /@layer inflight-heroui-components\b/);
assert.match(scopedHeroCss, /@layer inflight-heroui-utilities\b/);
assert.doesNotMatch(
  scopedHeroCss,
  /:scope\(/,
  "Functional :host selectors must not become invalid functional :scope selectors.",
);
assert.match(scopedHeroCss, /:scope:is\(\[data-theme=dark\]\)/);
const darkThemeRules = [...scopedHeroCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(
  (rule) => rule[1]?.includes(":scope:is([data-theme=dark])") === true,
);
for (const property of ["--default", "--default-hover", "--overlay", "--overlay-shadow"]) {
  assert.ok(
    darkThemeRules.some((rule) => new RegExp(`(?:^|;)\\s*${property}\\s*:`).test(rule[2] ?? "")),
    `The board's own dark root must receive ${property}.`,
  );
}
assert.match(boardCss, /@scope\s*\(\.inflight-board\)\s*\{[^}]*all:\s*revert-layer;/);
assert.doesNotMatch(boardCss, /all:\s*revert-layer\s*!important/);
const originalImports = [...boardCss.matchAll(/@import "([^"\n]+)"(?: layer\(([^)]+)\))?;/g)];
assert.equal(originalImports[0]?.[1], "./heroui-scoped.css");
assert.equal(originalImports[0][2], undefined);
for (const entry of originalImports.slice(1)) {
  assert.equal(entry[2], "inflight-board", "Every original override must follow HeroUI's layers.");
  const componentCss = await readFile(new URL(entry[1]!, boardEntry), "utf8");
  assert.match(componentCss, /@scope\s*\(\.inflight-board\)/);
  assert.doesNotMatch(componentCss, /@keyframes\s+(?!inflight-board-)/);
}
assert.match(
  scopedHeroCss,
  /--spacing:\s*3\.5px[;}]/,
  "The original 14px root must determine HeroUI spacing independently of the host root.",
);
const scopedBaseCss = await readFile(new URL("./inflight-base.css", boardEntry), "utf8");
assert.match(scopedBaseCss, /--font-sans:\s*var\(--font\)/);
assert.match(scopedBaseCss, /--font-mono:\s*var\(--font\)/);
assert.match(scopedBaseCss, /--surface:\s*#101013;/);
assert.match(scopedBaseCss, /--radius:\s*16px;/);
assert.match(scopedBaseCss, /:scope :focus-visible\s*\{\s*outline:\s*2px solid var\(--queue\);/);
assert.match(
  scopedBaseCss,
  /:scope\s+\*\s*\{[^}]*scrollbar-width:\s*auto;[^}]*scrollbar-color:\s*auto;/,
  "A host's standard scrollbar properties must not replace the original 12px scrollbars.",
);
assert.match(scopedBaseCss, /:scope\s+\.text-sm\s*\{\s*font-size:\s*12\.25px;/);
for (const [selector, property, value] of [
  ["pointer-events-none", "pointer-events", "none"],
  ["absolute", "position", "absolute"],
  ["inset-0", "inset", "0"],
  ["overflow-hidden", "overflow", "hidden"],
  ["h-full", "height", "100%"],
  ["w-full", "width", "100%"],
] as const) {
  const rule = new RegExp(`:scope\\s+\\.${selector}\\s*\\{([^}]*)\\}`).exec(scopedBaseCss);
  assert.ok(rule, `Missing scoped original utility .${selector}.`);
  assert.match(
    rule[1] ?? "",
    new RegExp(`(?:^|;)\\s*${property}:\\s*${value}\\s*(?:;|$)`),
    `The packed board must own original dither layout for .${selector}.`,
  );
}
assert.match(boardCss, /@import "\.\/components\/Timeline\.css" layer\(inflight-board\);/);
const boardModule = await readFile(boardEntry, "utf8");
assert.doesNotMatch(
  boardModule,
  /inflight\.css/,
  "The host must own the Inflight stylesheet import.",
);
for (const file of [
  "./InflightBoard.js",
  "./InflightBoard.d.ts",
  "./inflight.css",
  "./heroui-scoped.css",
  "./components/Timeline.css",
  "./components/RunSheet.css",
  "./lib/claude-code-mark.js",
  "./assets/AlloVariable.woff2",
  "./assets/Allo-OFL.txt",
  "./assets/HeroUI-LICENSE.txt",
  "./assets/Tailwind-LICENSE.txt",
  "./assets/tw-animate-css-LICENSE.txt",
  "./assets/conductor.png",
  "./assets/opencode.png",
]) {
  const info = await stat(new URL(file, boardEntry));
  assert.ok(info.isFile() && info.size > 0, `Missing packed Inflight file: ${file}`);
}

const iconModule = await readFile(new URL("./components/icons.js", boardEntry), "utf8");
assert.doesNotMatch(
  iconModule,
  /\?raw|simple-icons\/icons\//,
  "Packed icons must not require a consumer-specific raw loader.",
);
assert.match(iconModule, /new URL\("\.\.\/assets\/conductor\.png", import\.meta\.url\)\.href/);
assert.match(iconModule, /new URL\("\.\.\/assets\/opencode\.png", import\.meta\.url\)\.href/);
const markModule = await readFile(new URL("./lib/claude-code-mark.js", boardEntry), "utf8");
const markLiteral = /export const CLAUDE_CODE_PATH\s*=\s*("[^"]+")/.exec(markModule)?.[1];
assert.ok(
  typeof markLiteral === "string" && markLiteral.length > 0,
  "Packed Claude Code mark is missing.",
);
assert.equal(
  JSON.parse(markLiteral),
  "M21 10.5h3v3h-3v3h-1.5v3H18v-3h-1.5v3H15v-3H9v3H7.5v-3H6v3H4.5v-3H3v-3H0v-3h3v-6h18Zm-15 0h1.5v-3H6Zm10.5 0H18v-3h-1.5z",
);

console.log(
  "Packed core, GitHub, Get Modular and React public entrypoints passed in an isolated consumer.",
);
