import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parse } from "postcss";

const stylesheet = new URL(import.meta.resolve("@pr-monitor/react/inflight.css"));

await test("compiled HeroUI theme selectors retain valid functional host conditions", async () => {
  const styles = parse(await readFile(new URL("./heroui-scoped.css", stylesheet), "utf8"));
  const darkTokens = new Set<string>();
  styles.walkRules((rule) => {
    assert.doesNotMatch(
      rule.selector,
      /:scope\(/,
      "A functional :scope invalidates the entire theme selector list in the browser.",
    );
    if (rule.selector.includes(":scope:is([data-theme=dark])")) {
      rule.walkDecls((declaration) => {
        darkTokens.add(declaration.prop);
      });
    }
  });
  for (const property of ["--default", "--default-hover", "--overlay", "--overlay-shadow"]) {
    assert.ok(darkTokens.has(property), `The board's own dark root must receive ${property}.`);
  }
});

await test("the packed board owns the original dither layout without host Tailwind utilities", async () => {
  const styles = parse(await readFile(new URL("./inflight-base.css", stylesheet), "utf8"));
  const expected = new Map<string, readonly [string, string]>([
    [".pointer-events-none", ["pointer-events", "none"]],
    [".absolute", ["position", "absolute"]],
    [".inset-0", ["inset", "0"]],
    [".overflow-hidden", ["overflow", "hidden"]],
    [".h-full", ["height", "100%"]],
    [".w-full", ["width", "100%"]],
  ]);
  for (const [selector, declaration] of expected) {
    let actual: string | undefined;
    styles.walkRules(`:scope ${selector}`, (rule) => {
      rule.walkDecls(declaration[0], (property) => {
        actual = property.value;
      });
    });
    assert.equal(actual, declaration[1], `Missing original layout for ${selector}.`);
  }
});
