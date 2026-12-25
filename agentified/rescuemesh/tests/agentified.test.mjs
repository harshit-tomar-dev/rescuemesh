// Agentification checks for this site: network/manifest validity, action
// registration and effects, bridge caller policy, dialog words, privacy scan.
// Run: node --test tests/agentified.test.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const NETWORK = "rescuemesh_coordinator";
const FRONT = "rescue_coordinator";
const READ_ACTION = "get_rescue_state";
const IRREVERSIBLE = "confirm_dispatch";
const siteFile = (name) => new URL(`../${name}`, import.meta.url);

async function loadJson(name) {
  return JSON.parse(await readFile(siteFile(name), "utf8"));
}
async function collect(registerModule) {
  const defs = [];
  await registerModule({ register: (def) => defs.push(def) });
  return defs;
}

test("manifest and network agree; no demo mode; sample queries match", async () => {
  const manifest = await loadJson("agent-manifest.json");
  const network = await loadJson(`${NETWORK}.network.json`);
  assert.equal(manifest.networks[0].name, NETWORK);
  assert.equal(manifest.networks[0].front_man, FRONT);
  assert.deepEqual(manifest.networks[0].sample_queries, network.metadata.sample_queries);
  assert.equal(network.demo_mode, undefined);
  const text = JSON.stringify(network);
  assert.ok(!text.includes("TODO"), "network still contains TODO");
  assert.ok(!/sk-[A-Za-z0-9]|otk_[A-Za-z0-9]/.test(text), "network contains a key-like string");
  const agents = network.tools.map((t) => t.name);
  assert.ok(agents.includes(FRONT));
  assert.equal(manifest.peer_policy.mode, "closed");
});

test("every agentTool is registered locally or on the bridge, with effects", async () => {
  const manifest = await loadJson("agent-manifest.json");
  const local = await collect((await import("../site-actions.js")).registerActions);
  const bridge = await collect((await import("../bridge/bridge-actions.js")).registerActions);
  const byName = new Map();
  for (const def of [...local, ...bridge]) {
    if (!byName.has(def.name)) byName.set(def.name, []);
    byName.get(def.name).push(def);
  }
  for (const name of manifest.actions.agentTools) {
    assert.ok(byName.has(name), `${name} not registered`);
    for (const def of byName.get(name)) {
      assert.ok(["read", "write", "irreversible"].includes(def.effect), `${name} effect`);
      assert.ok(def.description.length > 40 && !def.description.includes("TODO"), `${name} description`);
      assert.equal(def.inputSchema.additionalProperties, false, `${name} schema closed`);
    }
  }
  const irr = byName.get(IRREVERSIBLE);
  assert.ok(irr.some((d) => d.effect === "irreversible"), "irreversible action classified");
});

test("bridge writes list exact callers, never star; shared reads are public-only", async () => {
  const bridge = await collect((await import("../bridge/bridge-actions.js")).registerActions);
  for (const def of bridge) {
    assert.equal(def.availability, "bridge");
    assert.ok(Array.isArray(def.callerOrigins) && def.callerOrigins.length > 0, def.name);
    if (def.effect !== "read") {
      assert.ok(!def.callerOrigins.includes("*"), `${def.name} write must not allow *`);
    }
  }
});

test("read action executes and returns demo-labelled public state", async () => {
  const local = await collect((await import("../site-actions.js")).registerActions);
  const read = local.find((d) => d.name === READ_ACTION);
  const result = await read.execute({});
  assert.ok(result && typeof result === "object");
  const text = JSON.stringify(result).toLowerCase();
  assert.ok(text.includes("demo"), "state labels synthetic demo data");
  assert.ok(!text.includes("exactaddress") && !text.includes("pickup_code"),
    "public state must not contain private fields");
});

test("dialog words and greeting are filled in", async () => {
  const { AssistantMount } = await import("../site.js");
  assert.ok(AssistantMount.GREETING.length > 20 && !AssistantMount.GREETING.includes("TODO"));
  const dialog = AssistantMount.DIALOGS[IRREVERSIBLE];
  assert.ok(dialog, "dialog for irreversible action");
  for (const key of ["title", "sentence", "confirm", "decline"]) {
    assert.ok(dialog[key] && !dialog[key].includes("TODO"), key);
  }
});

test("vercel headers: CORS only on public agent files, bridge frameable", async () => {
  const vercel = await loadJson("vercel.json");
  const corsSources = vercel.headers
    .filter((h) => h.headers.some((x) => x.key === "Access-Control-Allow-Origin" && x.value === "*"))
    .map((h) => h.source);
  assert.ok(corsSources.includes("/agent-manifest.json"));
  assert.ok(corsSources.includes(`/${NETWORK}.network.json`));
  assert.ok(!corsSources.some((s) => s.includes("bridge")), "no CORS weakening on bridge");
  // Frame protection only on visitor pages; bridge must stay frameable
  // cross-origin for peer agent calls (no XFO/frame-ancestors under /bridge/).
  for (const rule of vercel.headers) {
    const keys = rule.headers.map((x) => x.key);
    if (rule.source.includes("bridge") || rule.source === "/(.*)") {
      assert.ok(!keys.includes("X-Frame-Options"), `no XFO on ${rule.source}`);
      assert.ok(!rule.headers.some((x) => x.value.includes("frame-ancestors")),
        `no frame-ancestors on ${rule.source}`);
    }
  }
  assert.ok(vercel.headers.some((h) => h.source === "/index.html"
    && h.headers.some((x) => x.key === "X-Frame-Options" && x.value === "SAMEORIGIN")),
    "visitor pages carry X-Frame-Options SAMEORIGIN");
  const globalRule = vercel.headers.find((h) => h.source === "/(.*)");
  assert.ok(globalRule.headers.some((x) => x.key === "X-Content-Type-Options" && x.value === "nosniff"));
  assert.ok(globalRule.headers.some((x) => x.key === "Content-Security-Policy-Report-Only"),
    "CSP is report-only until browser-verified");
  const sandbox = vercel.headers.find((h) => h.source === "/runtime/sandbox-worker.js");
  assert.ok(sandbox.headers[0].value.includes("default-src 'none'"));
});
