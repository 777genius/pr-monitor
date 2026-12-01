import assert from "node:assert/strict";
import { realpath, stat } from "node:fs/promises";
import { dirname, extname, isAbsolute, relative, resolve, sep } from "node:path";
import { observeSourceGraph } from "@agent-teams/engineering-foundation/source-graph";
import {
  checkFeatureModuleOnDisk,
  formatNodeReport,
} from "@agent-teams/feature-module-standard/node";
import { checkModuleLayout } from "@get-modular/conformance";
import type { LayoutImport } from "@get-modular/conformance";
import type { ModuleProfile } from "./module-profile.ts";

export interface StaticAssetReference {
  from: string;
  specifier: string;
  kind: string;
  mode: string;
}

/**
 * The source graph intentionally models executable modules, not bundler assets.
 * Permit only existing CSS/PNG files contained by the package source root; a
 * missing asset, external path, symlink escape, or executable import remains
 * an unresolved runtime reference and fails the architecture gate.
 */
export async function isOwnedStaticAssetReference(
  root: string,
  sourceRoot: string,
  reference: StaticAssetReference,
): Promise<boolean> {
  if (
    reference.kind !== "static" ||
    reference.mode !== "runtime" ||
    isAbsolute(reference.specifier)
  ) {
    return false;
  }

  const extension = extname(reference.specifier).toLowerCase();
  if (extension !== ".css" && extension !== ".png") return false;

  try {
    const sourceDirectory = await realpath(resolve(root, sourceRoot));
    const importer = resolve(root, reference.from);
    const target = await realpath(resolve(dirname(importer), reference.specifier));
    const relativeTarget = relative(sourceDirectory, target);
    if (
      relativeTarget === "" ||
      relativeTarget === ".." ||
      relativeTarget.startsWith(`..${sep}`) ||
      isAbsolute(relativeTarget)
    ) {
      return false;
    }
    return (await stat(target)).isFile();
  } catch {
    return false;
  }
}

export async function checkModule(root: string, module: ModuleProfile) {
  const graph = await observeSourceGraph({
    consumerRoot: root,
    roots: [module.sourceRoot, module.testFeaturesRoot],
  });
  assert.deepEqual(graph.parseFailures, [], module.id);
  const unresolvedReferences: typeof graph.unresolved = [];
  for (const reference of graph.unresolved) {
    if (await isOwnedStaticAssetReference(root, module.sourceRoot, reference)) continue;
    unresolvedReferences.push(reference);
  }
  assert.deepEqual(unresolvedReferences, [], module.id);
  const unresolvedRuntimeReferences: Array<{
    reference: (typeof graph.unresolvedRuntimeReferences)[number];
    root: string;
    sourceDirectory: string | null;
    importer: string;
    candidate: string;
    resolvedTarget: string | null;
    relativeTarget: string | null;
    regularFile: boolean;
  }> = [];
  for (const reference of graph.unresolvedRuntimeReferences) {
    if (await isOwnedStaticAssetReference(root, module.sourceRoot, reference)) continue;
    const importer = resolve(root, reference.from);
    const candidate = resolve(dirname(importer), reference.specifier);
    let sourceDirectory: string | null = null;
    let resolvedTarget: string | null = null;
    let relativeTarget: string | null = null;
    let regularFile = false;
    try {
      sourceDirectory = await realpath(resolve(root, module.sourceRoot));
      resolvedTarget = await realpath(candidate);
      relativeTarget = relative(sourceDirectory, resolvedTarget);
      regularFile = (await stat(resolvedTarget)).isFile();
    } catch {
      // The structured assertion below records missing or unresolvable assets.
    }
    unresolvedRuntimeReferences.push({
      reference,
      root,
      sourceDirectory,
      importer,
      candidate,
      resolvedTarget,
      relativeTarget,
      regularFile,
    });
  }
  assert.deepEqual(unresolvedRuntimeReferences, [], module.id);
  const moduleComposition = graph.files.filter((file) =>
    module.moduleAssembly.some((path) => file === path || file.startsWith(path + "/")),
  );
  const report = await checkFeatureModuleOnDisk({
    consumerRoot: root,
    sourceRoots: [module.sourceRoot],
    testRoots: [module.testFeaturesRoot],
    testFeaturesRoot: module.testFeaturesRoot,
    structure: {
      featureRoots: module.features.map((feature) => feature.root),
      roleRoots: module.features.flatMap((feature) => feature.layers),
      featuresRoots: [module.sourceRoot + "/features"],
    },
    surfaces: module.surfaces,
    moduleComposition,
    useEdges: [],
  });
  assert.ok(report.ok, formatNodeReport(report));
  const files = graph.files.filter((file) => file.startsWith(module.sourceRoot + "/"));
  assert.ok(files.length > 1, "A production package must contain a real feature.");
  for (const edge of graph.external.filter((candidate) => files.includes(candidate.from))) {
    const composition =
      edge.from.includes("/composition/") || moduleComposition.includes(edge.from);
    assert.ok(
      !edge.specifier.startsWith("@agent-teams/"),
      "Development tooling leaked into production.",
    );
    assert.ok(
      !edge.specifier.startsWith("@get-modular/") || composition,
      "Get Modular imported outside composition.",
    );
    if (module.id === "core") {
      assert.fail("Core must have no external runtime or type dependency: " + edge.specifier);
    }
  }
  if (module.id === "github") {
    const exports = graph.runtimeExports.filter((file) =>
      file.path.includes("/application/use-cases/"),
    );
    for (const file of exports) {
      assert.equal(file.status, "complete", file.path);
    }
    const imports: LayoutImport[] = graph.edges
      .filter((edge) => files.includes(edge.from))
      .map((edge) => ({
        from: edge.from,
        to: edge.to,
        mode: edge.mode === "runtime" ? "value" : "type",
      }));
    const layout = checkModuleLayout({
      files,
      imports,
      useCaseExports: Object.fromEntries(exports.map((file) => [file.path, file.exports])),
    });
    assert.deepEqual(layout.violations, [], module.id);
  }
  return files.length;
}
