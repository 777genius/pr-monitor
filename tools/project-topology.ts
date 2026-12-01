import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { projectQualitySourceTopology } from "@agent-teams/feature-module-standard/quality-topology";
import { profilePath } from "./module-profile.ts";

const outputPath = "architecture/foundation/quality-source-topology.json";
const profileBytes = await readFile(profilePath, "utf8");
const profile: unknown = JSON.parse(profileBytes);
const projected = projectQualitySourceTopology(
  profile,
  "architecture/foundation/source-dependencies.yaml",
);
const topology = {
  ...projected,
  censusRoots: ["."],
  // Package-local asset preparation is executable build tooling, not production TS source.
  toolingFiles: [
    ...new Set([...projected.toolingFiles, "packages/react/scripts/copy-assets.mjs"]),
  ].toSorted(),
  derivedFrom: [
    { path: profilePath, sha256: createHash("sha256").update(profileBytes).digest("hex") },
  ],
};
if (process.argv[2] === "--write" && process.argv.length === 3) {
  await writeFile(outputPath, JSON.stringify(topology, null, 2) + "\n");
} else {
  assert.equal(process.argv.length, 2, "Only --write is an admitted mutation.");
  const observed: unknown = JSON.parse(await readFile(outputPath, "utf8"));
  assert.deepEqual(observed, topology, "Quality topology is stale; inspect and regenerate it.");
}
