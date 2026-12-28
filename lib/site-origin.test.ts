import assert from "node:assert/strict";
import test from "node:test";
import { resolveSiteOrigin } from "./site-origin";

test("derives the current request origin for different deployments", () => {
  assert.equal(resolveSiteOrigin(undefined, "one.example", "https"), "https://one.example");
  assert.equal(resolveSiteOrigin("", "two.example:8443", "https"), "https://two.example:8443");
  assert.equal(resolveSiteOrigin(undefined, "plain.example", "http"), "http://plain.example");
  assert.equal(resolveSiteOrigin(undefined, "plain.example", "invalid"), "https://plain.example");
  assert.equal(resolveSiteOrigin(undefined, "localhost:3000", null), "http://localhost:3000");
  assert.equal(resolveSiteOrigin(undefined, "[::1]:3000", null), "http://[::1]:3000");
  assert.equal(
    resolveSiteOrigin(undefined, "test.localhost:3000", null),
    "http://test.localhost:3000"
  );
});

test("a valid canonical origin overrides the requested host", () => {
  assert.equal(
    resolveSiteOrigin("https://canonical.example/", "preview.example", "http"),
    "https://canonical.example"
  );
  assert.equal(
    resolveSiteOrigin("not a URL", "preview.example", "https"),
    "https://preview.example"
  );
  assert.equal(
    resolveSiteOrigin("https://user:pass@canonical.example", "preview.example", "https"),
    "https://preview.example"
  );
});

test("rejects invalid Host values rather than constructing misleading URLs", () => {
  for (const host of [
    null,
    "",
    "example.com/other",
    "example.com@evil.example",
    "example.com, evil.example",
    "example.com\r\nBad: value",
  ]) {
    assert.equal(resolveSiteOrigin(undefined, host, null), null);
  }
});
