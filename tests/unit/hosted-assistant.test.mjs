import test from "node:test";
import assert from "node:assert/strict";
import { callOtari, createTicket, healthStatus, rateLimit, shapeChat, ticketNumber, ticketsToXlsx, validateTicket, _store } from "../../agentified/rescuemesh/api/_lib.js";

test("ticket number format", () => assert.match(ticketNumber(new Date("2026-12-26T00:00:00Z"), 7), /^RM-20261226-0007$/));
test("ticket validation", () => {
  assert.ok(validateTicket({ subject: "x", message: "hi" }).errors.length >= 2);
  assert.equal(validateTicket({ subject: "Help", message: "Need demo help", contact: "bad" }).errors.length, 1);
  assert.equal(validateTicket({ subject: "Help", message: "Need demo help", contact: "a@b.co" }).errors.length, 0);
});
test("create ticket idempotent + memory warning", async () => {
  const body = { subject: "Demo", message: "How to run?", idempotencyKey: "test-idem-1" };
  const a = await createTicket(body, {}); const b = await createTicket(body, {});
  assert.equal(a.ticket.ticketNumber, b.ticket.ticketNumber); assert.equal(b.duplicate, true);
  assert.match(a.warning, /not durable/);
});
test("webhook durable", async () => {
  const r = await createTicket({ subject: "Sheet", message: "Record me please" },
    { TICKET_WEBHOOK_URL: "https://example.invalid/hook" }, async () => ({ ok: true }));
  assert.equal(r.durable, true);
});
test("xlsx export is a real zip with columns", () => {
  const buf = ticketsToXlsx(_store.tickets);
  assert.equal(buf.subarray(0, 2).toString(), "PK");
  assert.ok(buf.includes(Buffer.from("Ticket Number"))); assert.ok(buf.includes(Buffer.from("AI Summary")));
});
test("chat shaping caps + system prompt", () => {
  const { messages } = shapeChat({ messages: [{ role: "user", content: "hi" }] });
  assert.equal(messages[0].role, "system"); assert.match(messages[0].content, /SYNTHETIC/);
  assert.ok(shapeChat({ messages: [] }).errors);
});
test("callOtari mocked, no key leakage", async () => {
  const noKey = await callOtari([], {}); assert.equal(noKey.status, 503);
  let seenAuth = "";
  const ok = await callOtari([{ role: "user", content: "hi" }], { OTARI_API_KEY: "test-only" },
    async (url, opts) => { seenAuth = opts.headers.authorization;
      return { ok: true, json: async () => ({ choices: [{ message: { content: "Hello" } }] }) }; });
  assert.equal(ok.reply, "Hello"); assert.equal(seenAuth, "Bearer test-only");
  const bad = await callOtari([], { OTARI_API_KEY: "test-only" }, async () => ({ ok: false, status: 401 }));
  assert.ok(!bad.error.includes("test-only"));
});
test("rate limit", () => {
  for (let i = 0; i < 3; i++) assert.equal(rateLimit("test-ip", { limit: 3 }), true);
  assert.equal(rateLimit("test-ip", { limit: 3 }), false);
});

test("health reports booleans only, no secrets", () => {
  const h = healthStatus({ OTARI_API_KEY: "secret-value", TICKET_WEBHOOK_URL: "https://x" });
  assert.equal(h.configured.otariKey, true); assert.equal(h.configured.adminExport, false);
  assert.ok(!JSON.stringify(h).includes("secret-value"));
  assert.match(healthStatus({}).ticketStorage, /not durable/);
});
