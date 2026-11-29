import { rm } from "node:fs/promises";

// These are exclusively this repository's compiler outputs.
for (const path of [
  ".test-build",
  "packages/core/dist",
  "packages/github/dist",
  "packages/react/dist",
]) {
  await rm(path, { recursive: true, force: true });
}
