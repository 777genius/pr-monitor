import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { createFetchTransport, createGitHubReader } from "../../../src/index.js";
import { fixture, now, repository } from "./fixture.js";

await test("HTTP host reads actual streamed JSON with host-only credentials and GET requests", async () => {
  const api = fixture();
  const received: {
    readonly method: string | undefined;
    readonly authorization: string | undefined;
  }[] = [];
  const server = createServer((request, response) => {
    received.push({ method: request.method, authorization: request.headers.authorization });
    void api
      .transport({ path: request.url ?? "/", headers: {} })
      .then((result) => {
        response.writeHead(result.status, { "content-type": "application/json" });
        return response.end(JSON.stringify(result.body));
      })
      .catch(() => {
        response.writeHead(500);
        return response.end();
      });
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  try {
    const address = server.address();
    assert.ok(address !== null && typeof address !== "string");
    const hostFetch: typeof fetch = (input, init) => {
      assert.ok(typeof input === "string");
      const url = new URL(input);
      assert.equal(url.origin, "https://api.github.com");
      assert.equal(init?.redirect, "error");
      return fetch(`http://127.0.0.1:${address.port}${url.pathname}${url.search}`, init);
    };
    const transport = createFetchTransport({
      fetch: hostFetch,
      getToken: async () => "TEST_ONLY_CREDENTIAL",
    });
    const result = await createGitHubReader({ transport, now: () => now }).get({
      pullRequest: { repository, number: 3 },
    });
    assert.ok(result.ok);
    assert.equal(result.value.runs.length, 2);
    assert.ok(
      received.every(
        (item) => item.method === "GET" && item.authorization === "Bearer TEST_ONLY_CREDENTIAL",
      ),
    );
    assert.ok(!JSON.stringify(result).includes("TEST_ONLY_CREDENTIAL"));
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error !== undefined) {
          reject(error);
        } else {
          resolve();
        }
      });
    });
  }
});

await test("Fetch rejects oversized/malformed bodies and forbidden paths without exposing provider text", async () => {
  for (const payload of ["not-json-secret", "x".repeat(4 * 1024 * 1024 + 1)]) {
    const transport = createFetchTransport({ fetch: async () => new Response(payload) });
    const result = await createGitHubReader({ transport }).list({ repository });
    assert.ok(!result.ok);
    assert.equal(result.error.kind, "invalid_response");
    assert.ok(!JSON.stringify(result).includes("not-json-secret"));
  }
  let calls = 0;
  const transport = createFetchTransport({
    fetch: async () => {
      calls++;
      return new Response("[]");
    },
  });
  await assert.rejects(transport({ path: "/repos/example/project/contents/secrets", headers: {} }));
  assert.equal(calls, 0);
  assert.equal(
    (await transport({ path: "/repos/example/foo..bar/pulls", headers: {} })).status,
    200,
  );
});

await test("invalid UTF-8 stays a provider error and unfinished streams are cancelled", async () => {
  let cancellations = 0;
  const invalid = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(Uint8Array.of(0xff));
    },
    cancel() {
      cancellations++;
      throw new Error("private cleanup failure");
    },
  });
  const transport = createFetchTransport({ fetch: async () => new Response(invalid) });
  const result = await createGitHubReader({ transport }).list({ repository });
  assert.ok(!result.ok);
  assert.equal(result.error.kind, "invalid_response");
  assert.equal(cancellations, 1);
  assert.ok(!invalid.locked);
  assert.ok(!JSON.stringify(result).includes("private cleanup failure"));

  const incomplete = createFetchTransport({ fetch: async () => new Response(Uint8Array.of(0xe2)) });
  const flushed = await createGitHubReader({ transport: incomplete }).list({ repository });
  assert.ok(!flushed.ok);
  assert.equal(flushed.error.kind, "invalid_response");

  const failed = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.error(new TypeError("private network failure"));
    },
  });
  const network = createFetchTransport({ fetch: async () => new Response(failed) });
  const offline = await createGitHubReader({ transport: network }).list({ repository });
  assert.ok(!offline.ok);
  assert.equal(offline.error.kind, "offline");
  assert.ok(!failed.locked);
});

await test("response cleanup cannot hide authorization loss or rate limiting", async () => {
  for (const [status, kind] of [
    [401, "unauthorized"],
    [403, "forbidden"],
    [404, "not_found"],
    [429, "rate_limited"],
  ] as const) {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      cancel() {
        cancelled = true;
        throw new Error("private cleanup failure");
      },
    });
    const transport = createFetchTransport({
      fetch: async () =>
        new Response(body, {
          status,
          headers: status === 429 ? { "retry-after": "60" } : {},
        }),
    });
    const result = await createGitHubReader({ transport, now: () => now }).list({ repository });
    assert.ok(!result.ok);
    assert.equal(result.error.kind, kind);
    assert.ok(cancelled);
    assert.ok(!JSON.stringify(result).includes("private cleanup failure"));
  }
});
