import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { performance } from "node:perf_hooks";

// Failed launches can return absent streams despite the encoded spawn result's string type.
function capturedOutput(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function runPackedProcess(
  stage: string,
  arguments_: readonly string[],
  cwd: string,
  timeout = 180000,
): void {
  console.log(`[pack:check] ${stage} started (timeout ${timeout}ms).`);
  const started = performance.now();
  const result = spawnSync(process.execPath, arguments_, { cwd, encoding: "utf8", timeout });
  const elapsed = Math.round(performance.now() - started);
  const diagnostic = [
    `[pack:check] ${stage} failed after ${elapsed}ms (timeout ${timeout}ms, status ${String(result.status)}, signal ${String(result.signal)}).`,
    `stdout:\n${capturedOutput(result.stdout)}`,
    `stderr:\n${capturedOutput(result.stderr)}`,
  ].join("\n");
  assert.equal(result.error, undefined, diagnostic);
  assert.equal(result.status, 0, diagnostic);
  console.log(`[pack:check] ${stage} completed in ${elapsed}ms.`);
}
