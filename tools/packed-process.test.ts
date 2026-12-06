import assert, { AssertionError } from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { runPackedProcess } from "./packed-process.ts";

function assertDiagnostic(error: unknown, stage: string): asserts error is AssertionError {
  assert.ok(error instanceof AssertionError);
  assert.ok(error.message.includes(`[pack:check] ${stage} failed after `));
  assert.match(error.message, /failed after \d+ms \(timeout \d+ms, status .+, signal .+\)\./);
  assert.match(error.message, /stdout:\n/);
  assert.match(error.message, /stderr:\n/);
}

await test("a nonzero child retains its stage, deadline, elapsed time and both output streams", () => {
  assert.throws(
    () => {
      runPackedProcess(
        "fixture install",
        [
          "-e",
          "process.stdout.write('install progress'); process.stderr.write('peer failure'); process.exitCode = 23;",
        ],
        process.cwd(),
      );
    },
    (error: unknown) => {
      assertDiagnostic(error, "fixture install");
      assert.match(error.message, /timeout 180000ms, status 23, signal null/);
      assert.match(error.message, /stdout:\ninstall progress/);
      assert.match(error.message, /stderr:\npeer failure/);
      return true;
    },
  );
});

await test("a timed-out child retains captured progress instead of discarding it", () => {
  assert.throws(
    () => {
      runPackedProcess(
        "fixture timeout",
        [
          "-e",
          "require('node:fs').writeSync(1, 'last progress'); require('node:fs').writeSync(2, 'last warning'); setInterval(() => {}, 1000);",
        ],
        process.cwd(),
        5000,
      );
    },
    (error: unknown) => {
      assertDiagnostic(error, "fixture timeout");
      assert.match(error.message, /ETIMEDOUT/);
      assert.match(error.message, /stdout:\nlast progress/);
      assert.match(error.message, /stderr:\nlast warning/);
      return true;
    },
  );
});

await test("a launch failure reports its stage even when child output is absent", () => {
  assert.throws(
    () => {
      runPackedProcess(
        "fixture launch",
        ["-e", ""],
        join(tmpdir(), `pr-monitor-missing-${randomUUID()}`),
      );
    },
    (error: unknown) => {
      assertDiagnostic(error, "fixture launch");
      assert.match(error.message, /ENOENT/);
      assert.match(error.message, /stdout:\n\nstderr:\n/);
      return true;
    },
  );
});
