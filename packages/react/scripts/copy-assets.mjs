import { cp, mkdir, readdir } from "node:fs/promises";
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

await copy(source);
