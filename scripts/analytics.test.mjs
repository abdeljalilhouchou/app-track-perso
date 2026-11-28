import test from "node:test";
import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import { sourceLoader } from "./test-source-loader.mjs";

const a = sourceLoader()("src/lib/analytics-id.ts");

test("addresses lose their ids, dates and queries", () => {
  assert.equal(a.cleanPath("/habits/3f2a9c1e-1b2c-4d5e-8f90-123456789abc"), "/habits/:id");
  assert.equal(a.cleanPath("/humeur?date=2026-11-28"), "/humeur");
  assert.equal(a.cleanPath("/bilan?semaine=2026-11-16&story=1"), "/bilan");
  assert.equal(a.cleanPath("/sport/2026-11-28#top"), "/sport/:date");
  assert.equal(a.cleanPath("/dashboard"), "/dashboard");
});

test("the browser and the server derive the same anonymous id", async () => {
  const userId = "11111111-1111-4111-8111-111111111111";
  const browser = a.toHex(await webcrypto.subtle.digest("SHA-256", new TextEncoder().encode(a.ANALYTICS_ID_PREFIX + userId)));
  const server = createHash("sha256").update(a.ANALYTICS_ID_PREFIX + userId).digest("hex").slice(0, 32);
  assert.equal(browser, server);
  assert.equal(browser.length, 32);
  assert.ok(!browser.includes("1111-"), "the account id does not show");
});
