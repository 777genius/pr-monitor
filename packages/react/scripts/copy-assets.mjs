import assert from "node:assert/strict";
import { cp, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, extname, join, relative, resolve } from "node:path";
import { atRule, parse, root } from "postcss";

const stylesSource = resolve("styles/inflight");
const assetsSource = resolve("assets/inflight");
const destination = resolve("dist/features/inflight");
const allowed = new Set([".css", ".woff2", ".png", ".svg", ".txt"]);

async function copy(sourceRoot, destinationRoot) {
  async function visit(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        await visit(path);
        continue;
      }
      if (!allowed.has(extname(entry.name))) {
        continue;
      }
      const target = join(destinationRoot, relative(sourceRoot, path));
      await mkdir(join(target, ".."), { recursive: true });
      await cp(path, target);
    }
  }
  await visit(sourceRoot);
}

// Compare the embedded mark against the exact installed dependency on every build.
const svg = await readFile(
  new URL(import.meta.resolve("simple-icons/icons/claudecode.svg")),
  "utf8",
);
const markModule = await readFile(
  new URL("../dist/features/inflight/lib/claude-code-mark.js", import.meta.url),
  "utf8",
);
const markLiteral = /export const CLAUDE_CODE_PATH\s*=\s*("[^"]+")/.exec(markModule)?.[1];
assert.ok(markLiteral, "Compiled Claude Code mark is missing.");
assert.equal(
  /\sd="([^"]+)"/.exec(svg)?.[1],
  JSON.parse(markLiteral),
  "Claude Code mark no longer matches pinned Simple Icons.",
);
await copy(stylesSource, destination);
await copy(assetsSource, join(destination, "assets"));

// Ship compiled styles: consumers must not need HeroUI's Tailwind 4 compiler or
// receive its document-wide preflight/theme. Native @scope also covers portals
// mounted inside this board by its React Aria portal provider.
const heroManifest = new URL(import.meta.resolve("@heroui/styles/package.json"));
const heroRequire = createRequire(heroManifest);
await cp(new URL("./LICENSE", heroManifest), join(destination, "assets", "HeroUI-LICENSE.txt"));
await cp(
  new URL("../../tw-animate-css/LICENSE", heroManifest),
  join(destination, "assets", "tw-animate-css-LICENSE.txt"),
);
await cp(
  join(dirname(heroRequire.resolve("tailwindcss/package.json")), "LICENSE"),
  join(destination, "assets", "Tailwind-LICENSE.txt"),
);
const heroCss = await readFile(new URL("./dist/heroui.min.css", heroManifest), "utf8");
assert.doesNotMatch(
  heroCss,
  /@(import|apply|theme|utility|variant)\b/,
  "HeroUI browser styles must be fully compiled.",
);
const parsed = parse(
  heroCss
    .replaceAll("--tw-", "--inflight-tw-")
    .replaceAll("--scroll-shadow-", "--inflight-heroui-scroll-shadow-"),
);
const animations = new Map();
parsed.walkAtRules("keyframes", (rule) => {
  const name = rule.params;
  const scoped = `inflight-heroui-${name}`;
  animations.set(name, scoped);
  rule.params = scoped;
});
parsed.walkDecls((declaration) => {
  if (declaration.prop !== "animation" && declaration.prop !== "animation-name") {
    return;
  }
  declaration.value = declaration.value.replace(
    /[a-zA-Z_][\w-]*/g,
    (word) => animations.get(word) ?? word,
  );
});
parsed.walkAtRules("layer", (rule) => {
  rule.params = rule.params.replace(/[\w-]+/g, (name) => `inflight-heroui-${name}`);
});
parsed.walkRules((rule) => {
  if (rule.parent?.type === "atrule" && rule.parent.name.endsWith("keyframes")) {
    return;
  }
  rule.selector = rule.selector
    .replace(/:(root|host)\b/g, ":scope")
    .replace(/(^|[\s,(>+~])(?:html|body)(?=[\s,.[#):>+~]|$)/g, "$1:scope");
});
// Property registrations are document-wide even when nested. Namespace them and
// keep them outside @scope so the same styles work without changing host props.
const registered = [];
parsed.walkAtRules("property", (rule) => {
  assert.match(rule.params, /^--inflight-/, "Global CSS property registration must be namespaced.");
  registered.push(rule.clone());
  rule.remove();
});
const scopedStyles = atRule({ name: "scope", params: "(.inflight-board)" });
scopedStyles.append(parsed.nodes);
const output = root();
output.append(...registered, scopedStyles);
await writeFile(join(destination, "heroui-scoped.css"), output.toString());
