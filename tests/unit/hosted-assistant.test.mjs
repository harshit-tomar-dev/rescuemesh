import test from "node:test";
import assert from "node:assert/strict";
import { callGateway, healthStatus, rateLimit, shapeChat } from "../../agentified/rescuemesh/api/_lib.js";

test("chat shaping caps + system prompt", () => {
  const { messages } = shapeChat({ messages: [{ role: "user", content: "hi" }] });
  assert.equal(messages[0].role, "system");
  assert.match(messages[0].content, /SYNTHETIC/);
  assert.ok(shapeChat({ messages: [] }).errors);
});

test("callGateway mocked, no key leakage", async () => {
  const noKey = await callGateway([], {}, {});
  assert.equal(noKey.status, 503);
  let seenAuth = "";
  const ok = await callGateway([{ role: "user", content: "hi" }], {}, { AI_GATEWAY_API_KEY: "test-only" },
    async (url, opts) => {
      seenAuth = opts.headers.authorization;
      return { ok: true, json: async () => ({ choices: [{ message: { content: "Hello" } }] }) };
    });
  assert.equal(ok.reply, "Hello");
  assert.equal(seenAuth, "Bearer test-only");
  const bad = await callGateway([], {}, { AI_GATEWAY_API_KEY: "test-only" }, async () => ({ ok: false, status: 401 }));
  assert.ok(!bad.error.includes("test-only"));
});

test("rate limit", () => {
  for (let i = 0; i < 3; i++) assert.equal(rateLimit("test-ip", { limit: 3 }), true);
  assert.equal(rateLimit("test-ip", { limit: 3 }), false);
});

test("health reports booleans only, no secrets", () => {
  const h = healthStatus({ AI_GATEWAY_API_KEY: "secret-value", ALLOWED_ORIGIN: "https://example.invalid" });
  assert.equal(h.configured.gatewayCredential, true);
  assert.equal(h.configured.allowedOrigin, true);
  assert.equal(h.provider, "Vercel AI Gateway");
  assert.ok(!JSON.stringify(h).includes("secret-value"));
});

test("provider failures log only the upstream status", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const result = await callGateway([], {}, { AI_GATEWAY_API_KEY: "test-only" },
    async () => ({ ok: false, status: 429, statusText: "private upstream details" }));
  assert.equal(result.status, 502);
  assert.deepEqual(warn.mock.calls[0].arguments, ["Hosted chat upstream HTTP status", 429]);
  assert.ok(!JSON.stringify(result).includes("private upstream details"));
});

test("chat passes only known aggregate numbers and enumerated statuses", () => {
  const { messages } = shapeChat({ messages: [{ role: "user", content: "What next?" }],
    snapshot: { placed: 25, unmet: 15, hope: "private-data", notes: "private-data", status: "private-data" } });
  assert.match(messages[0].content, /"placed":25/);
  assert.doesNotMatch(messages[0].content, /private-data/);
});

test("local assistant follows the actual rescue through withdrawal and recovery", async () => {
  const { answer, snapshot } = await import("../../agentified/rescuemesh/js/assistant.js");
  const { App: { page } } = await import("../../agentified/rescuemesh/app.js");
  page.startDemo();
  assert.equal(snapshot(page.getState()).hope, 15);
  page.triggerRecovery({event: "beta-withdrawn", simulated: true});
  assert.match(answer("Current status", page.getState()), /25 of 40.*15 unmet/);
  assert.match(answer("Can I dispatch?", page.getState()), /blocked/);
  page.recalculate();
  assert.equal(snapshot(page.getState()).seva, 40);
  assert.match(answer("Current status", page.getState()), /40 of 40.*0 unmet/);
  assert.equal(answer("Describe the design", page.getState()), null);
});

test("Gateway uses the current Vercel identity and ignores visitor credentials", async () => {
  const request = { headers: { authorization: "Bearer visitor", "x-vercel-oidc-token": "deployment-test" } };
  assert.equal((await callGateway([], request, {})).status, 503);
  const result = await callGateway([], request, { VERCEL: "1" }, async (url, opts) => {
    assert.equal(url, "https://ai-gateway.vercel.sh/v1/chat/completions");
    assert.equal(opts.headers.authorization, "Bearer deployment-test");
    assert.equal(JSON.parse(opts.body).model, "google/gemini-3.1-flash-lite");
    return { ok: true, json: async () => ({ choices: [{ message: { content: "hello" } }] }) };
  });
  assert.equal(result.reply, "hello");
});

test("direct Gemini credentials are never routed through the gateway", async () => {
  const result = await callGateway([], {}, { GEMINI_API_KEY: "direct-test", AI_GATEWAY_API_KEY: "gateway-test" }, async (url, opts) => {
    assert.equal(new URL(url).hostname, "generativelanguage.googleapis.com");
    assert.equal(opts.headers.authorization, "Bearer direct-test");
    return { ok: true, json: async () => ({ choices: [{ message: { content: "direct" } }] }) };
  });
  assert.equal(result.reply, "direct");
});

test("device assistant requires an installed model and releases it", async () => {
  const {deviceAnswer} = await import("../../agentified/rescuemesh/js/assistant.js");
  const {App} = await import("../../agentified/rescuemesh/app.js");
  let released = false;
  const mock = {availability: async () => "downloadable", create: async () => ({
    prompt: async () => "device reply", destroy: () => { released = true; }
  })};
  assert.equal(await deviceAnswer("hi", App.page.getState(), [], mock), null);
  mock.availability = async () => "available";
  assert.equal(await deviceAnswer("hi", App.page.getState(), [], mock), "device reply");
  assert.ok(released);
});

test("Otari is opt-in and isolated from other model credentials", async () => {
  const env = { RESCUEMESH_PROVIDER: "otari", GEMINI_API_KEY: "other", AI_GATEWAY_API_KEY: "gateway" };
  assert.equal((await callGateway([], {}, env)).status, 503);
  env.OTARI_API_KEY = "test-only";
  assert.equal(healthStatus(env).provider, "Otari");
  const r = await callGateway([], {}, env, async (url, opts) => {
    assert.equal(url, "https://api.otari.ai/api/v1/chat/completions");
    assert.equal(opts.headers.authorization, "Bearer test-only");
    return {ok:true,json:async()=>({choices:[{message:{content:"ok"}}]})};
  });
  assert.equal(r.reply, "ok");
});
