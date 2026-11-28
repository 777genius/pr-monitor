import assert from "node:assert/strict";
import { observeSourceGraph } from "@agent-teams/engineering-foundation/source-graph";
import {
  checkFeatureModuleOnDisk,
  formatNodeReport,
} from "@agent-teams/feature-module-standard/node";
import { checkModuleLayout } from "@get-modular/conformance";
import type { LayoutImport } from "@get-modular/conformance";
import type { ModuleProfile } from "./module-profile.ts";

export async function checkModule(root: string, module: ModuleProfile) {
  const graph = await observeSourceGraph({
    consumerRoot: root,
    roots: [module.sourceRoot, module.testFeaturesRoot],
  });
  assert.deepEqual(graph.parseFailures, [], module.id);
  assert.deepEqual(graph.unresolved, [], module.id);
  assert.deepEqual(graph.unresolvedRuntimeReferences, [], module.id);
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
