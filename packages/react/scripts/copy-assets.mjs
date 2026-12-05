import assert from "node:assert/strict";
import { cp, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, extname, join, relative, resolve } from "node:path";
import { atRule, parse, root } from "postcss";

const stylesSource = resolve("styles/inflight");
const assetsSource = resolve("assets/inflight");
const destination = resolve("dist/features/inflight");
const allowed = new Set([".css", ".woff2", ".png", ".svg", ".txt"]);
const baseStyles = parse(await readFile(join(stylesSource, "inflight-base.css"), "utf8"));
const boardStyle = baseStyles.nodes.find(
  (node) => node.type === "rule" && node.selector === ".inflight-board",
);
const boardFont = boardStyle?.nodes.find(
  (node) => node.type === "decl" && node.prop === "font-size",
);
assert.match(
  boardFont?.value ?? "",
  /^\d+(?:\.\d+)?px$/,
  "The board must own its original root font size.",
);
const rootFontPixels = Number.parseFloat(boardFont.value);

function normalizeRootLengths(styles) {
  // rem declarations belong to the original document's 14px root. A scoped board
  // cannot change the host's html size. Media-query rem thresholds remain intact:
  // CSS media queries use the browser's initial font size, not document styles.
  styles.walkDecls((declaration) => {
    declaration.value = declaration.value.replace(
      /(?<![\w.-])-?(?:\d*\.)?\d+rem\b/g,
      (dimension) => `${Number((Number.parseFloat(dimension) * rootFontPixels).toFixed(6))}px`,
    );
  });
}

function namespaceAnimations(styles, prefix) {
  const animations = new Map();
  styles.walkAtRules("keyframes", (rule) => {
    const name = rule.params;
    animations.set(name, prefix + name);
    rule.params = prefix + name;
  });
  styles.walkDecls((declaration) => {
    if (
      declaration.prop === "animation" ||
      declaration.prop === "animation-name" ||
      declaration.prop.startsWith("--animate-")
    ) {
      declaration.value = declaration.value.replace(
        /[a-zA-Z_][\w-]*/g,
        (word) => animations.get(word) ?? word,
      );
    }
  });
}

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
      if (extname(entry.name) === ".css") {
        const styles = parse(await readFile(path, "utf8"));
        normalizeRootLengths(styles);
        namespaceAnimations(styles, "inflight-board-");
        // Component selector lists also contain upstream unprefixed alternatives.
        // Keep every rule inside the board; font faces remain document assets.
        if (entry.name !== "inflight.css") {
          styles.walkRules((rule) => {
            if (rule.parent?.type !== "atrule" || !rule.parent.name.endsWith("keyframes")) {
              rule.selector = rule.selector.replace(/\.inflight-board(?![\w-])/g, ":scope");
            }
          });
          const fonts = styles.nodes.filter(
            (node) => node.type === "atrule" && node.name === "font-face",
          );
          for (const font of fonts) {
            font.remove();
          }
          const scoped = atRule({ name: "scope", params: "(.inflight-board)" });
          scoped.append(styles.nodes);
          styles.append(...fonts, scoped);
        }
        await writeFile(target, styles.toString());
      } else {
        await cp(path, target);
      }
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
namespaceAnimations(parsed, "inflight-heroui-");
parsed.walkAtRules("layer", (rule) => {
  rule.params = rule.params.replace(/[\w-]+/g, (name) => `inflight-heroui-${name}`);
});
normalizeRootLengths(parsed);
parsed.walkRules((rule) => {
  if (rule.parent?.type === "atrule" && rule.parent.name.endsWith("keyframes")) {
    return;
  }
  rule.selector = rule.selector
    // :scope is not a functional pseudo-class. Keep the host condition in :is()
    // so the whole selector list remains valid and the board root gets its theme.
    .replaceAll(":host(", ":scope:is(")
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
