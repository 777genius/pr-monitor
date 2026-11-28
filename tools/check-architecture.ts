import assert from "node:assert/strict";
import { checkFeatureModule } from "@agent-teams/feature-module-standard";
import { conformanceCases } from "@agent-teams/feature-module-standard/fixtures";
import { checkModule } from "./architecture.ts";
import { readModuleProfile } from "./module-profile.ts";

for (const fixture of conformanceCases) {
  const report = checkFeatureModule(fixture.input);
  assert.equal(report.ok, fixture.ok, fixture.id);
  assert.deepEqual(
    report.diagnostics.map((item) => item.code).toSorted(),
    fixture.expect,
    fixture.id,
  );
}
for (const module of await readModuleProfile()) {
  const count = await checkModule(process.cwd(), module);
  console.log(`${module.id}: ${count} production files pass FMS and declared CMS scope.`);
}
