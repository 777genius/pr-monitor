import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { STANDARD } from "@agent-teams/feature-module-standard";
import type { LayerRole, SurfaceMap } from "@agent-teams/feature-module-standard/node";

export const profilePath = "architecture/foundation/feature-modules.json";

function record(value: unknown): Record<string, unknown> {
  assert.ok(typeof value === "object" && value !== null && !Array.isArray(value));
  return Object.fromEntries(Object.entries(value));
}

function text(value: unknown): string {
  assert.ok(typeof value === "string" && value.length > 0);
  return value;
}

function array(value: unknown): readonly unknown[] {
  assert.ok(Array.isArray(value));
  return value;
}

function texts(value: unknown): string[] {
  return array(value).map(text);
}

function layer(role: unknown): LayerRole {
  switch (role) {
    case "domain":
    case "application":
    case "contracts":
    case "adapters":
    case "composition":
    case "testing":
      return role;
    default:
      throw new Error("Unknown FMS layer role.");
  }
}

function surfaces(value: unknown): SurfaceMap {
  const data = record(value);
  const result: SurfaceMap = {
    public: data.public === undefined ? [] : texts(data.public),
    internalApi: data.internalApi === undefined ? [] : texts(data.internalApi),
    compositionContract:
      data.compositionContract === undefined ? [] : texts(data.compositionContract),
    compositionSurface: data.compositionSurface === undefined ? [] : texts(data.compositionSurface),
    testing: data.testing === undefined ? [] : texts(data.testing),
  };
  assert.ok(Object.keys(data).every((key) => Object.hasOwn(result, key)));
  return result;
}

function module(value: unknown) {
  const data = record(value);
  return {
    id: text(data.id),
    root: text(data.root),
    sourceRoot: text(data.sourceRoot),
    testRoots: texts(data.testRoots),
    testFeaturesRoot: text(data.testFeaturesRoot),
    features: array(data.features).map((item) => {
      const feature = record(item);
      return {
        root: text(feature.root),
        layers: array(feature.layers).map((layerValue) => {
          const layerData = record(layerValue);
          return { root: text(layerData.root), role: layer(layerData.role) };
        }),
      };
    }),
    surfaces: surfaces(data.surfaces),
    moduleAssembly: texts(data.moduleAssembly),
  };
}

export type ModuleProfile = ReturnType<typeof module>;

export function parseModuleProfile(value: unknown) {
  const profile = record(value);
  const standard = record(profile.standard);
  assert.equal(standard.id, STANDARD.id);
  assert.equal(standard.version, STANDARD.version);
  assert.equal(standard.digest, STANDARD.digest);
  assert.equal(standard.commit, "a9d0b5edc5a98337276a1f213dc8663fdb295beb");
  assert.equal(profile.status, "adopted");
  assert.deepEqual(profile.deviations, []);
  const cms = record(profile.consumerModuleStandard);
  assert.equal(cms.commit, "e5bed69b096949346b9c2ffeed24850f86abd406");
  assert.equal(
    cms.digest,
    "sha256:ef5044eef1da7a01f3ca40323cd17d9f2597fc22b5abb905c7c77e5318b408d7",
  );
  assert.deepEqual(cms.scope, ["github"]);
  assert.deepEqual(cms.fixedDependencyModules, ["core", "react"]);
  assert.deepEqual(cms.exceptions, []);
  const modules = array(profile.modules).map(module);
  assert.deepEqual(modules.map((item) => item.id).toSorted(), ["core", "github", "react"]);
  assert.equal(new Set(modules.map((item) => item.root)).size, modules.length);
  return modules;
}

export async function readModuleProfile() {
  const value: unknown = JSON.parse(await readFile(profilePath, "utf8"));
  const modules = parseModuleProfile(value);
  const directories = (await readdir("packages", { withFileTypes: true }))
    .filter((item) => item.isDirectory())
    .map((item) => "packages/" + item.name)
    .toSorted();
  assert.deepEqual(
    directories,
    modules.map((item) => item.root).toSorted(),
    "Unknown production package.",
  );
  return modules;
}
