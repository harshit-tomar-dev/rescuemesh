import test from "node:test";
import assert from "node:assert/strict";
import { callOtari, healthStatus, rateLimit, shapeChat } from "../../agentified/rescuemesh/api/_lib.js";

test("chat shaping caps + system prompt", () => {
  const { messages } = shapeChat({ messages: [{ role: "user", content: "hi" }] });
  assert.equal(messages[0].role, "system");
  assert.match(messages[0].content, /SYNTHETIC/);
  assert.ok(shapeChat({ messages: [] }).errors);
});

test("callOtari mocked, no key leakage", async () => {
  const noKey = await callOtari([], {});
  assert.equal(noKey.status, 503);
  let seenAuth = "";
  const ok = await callOtari([{ role: "user", content: "hi" }], { OTARI_API_KEY: "test-only" },
    async (url, opts) => {
      seenAuth = opts.headers.authorization;
      return { ok: true, json: async () => ({ choices: [{ message: { content: "Hello" } }] }) };
    });
  assert.equal(ok.reply, "Hello");
  assert.equal(seenAuth, "Bearer test-only");
  const bad = await callOtari([], { OTARI_API_KEY: "test-only" }, async () => ({ ok: false, status: 401 }));
  assert.ok(!bad.error.includes("test-only"));
});

test("rate limit", () => {
  for (let i = 0; i < 3; i++) assert.equal(rateLimit("test-ip", { limit: 3 }), true);
  assert.equal(rateLimit("test-ip", { limit: 3 }), false);
});

test("health reports booleans only, no secrets", () => {
  const h = healthStatus({ OTARI_API_KEY: "secret-value", ALLOWED_ORIGIN: "https://example.invalid" });
  assert.equal(h.configured.otariKey, true);
  assert.equal(h.configured.allowedOrigin, true);
  assert.equal(h.configured.otariModel, false);
  assert.ok(!JSON.stringify(h).includes("secret-value"));
});

test("provider failures log only the upstream status", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const result = await callOtari([], { OTARI_API_KEY: "test-only" },
    async () => ({ ok: false, status: 429, statusText: "private upstream details" }));
  assert.equal(result.status, 502);
  assert.deepEqual(warn.mock.calls[0].arguments, ["Hosted chat upstream HTTP status", 429]);
  assert.ok(!JSON.stringify(result).includes("private upstream details"));
});
