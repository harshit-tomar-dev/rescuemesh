// Local interoperability/flow tests: main App.page demo + recovery + dispatch,
// peer stores and bridge actions. No browser, no LLM key, no network.
// Live peer-agent calls need a visitor key and are verified separately.
import assert from "node:assert/strict";
import test from "node:test";

const main = (await import("../../agentified/rescuemesh/app.js")).App.page;
const alpha = (await import("../../agentified/seva-kitchen-alpha/app.js")).App.page;
const beta = (await import("../../agentified/hope-tiffin-beta/app.js")).App.page;
const riders = (await import("../../agentified/swiftseva-riders/app.js")).App.page;

test("Evening Harvest demo: 40 allocated Alpha 25 + Beta 15, Beta rejects milk", () => {
  main.resetOperation();
  const result = main.startDemo();
  assert.equal(result.ok, true, JSON.stringify(result).slice(0, 400));
  const state = main.getState();
  assert.equal(state.plan.totalAllocated, 40);
  const byNgo = {};
  for (const line of state.plan.lines) byNgo[line.ngoId] = (byNgo[line.ngoId] || 0) + line.quantity;
  assert.equal(byNgo["seva-kitchen-alpha"], 25);
  assert.equal(byNgo["hope-tiffin-beta"], 15);
  const betaOffer = state.offers.find((o) => o.ngoId === "hope-tiffin-beta");
  assert.ok(betaOffer.rejections.some((r) => r.batchId === "B1"),
    "Beta must reject the milk batch");
  assert.ok(JSON.stringify(state).toLowerCase().includes("demo"));
  assert.ok(!JSON.stringify(state).includes("pickup_code"));
});

test("Rescue Recovery: Beta withdrawal replans unmet 15, fresh approval, dispatch", () => {
  const recovery = main.triggerRecovery({ event: "beta-withdrawn", simulated: true });
  assert.equal(recovery.ok, true, JSON.stringify(recovery).slice(0, 400));
  let state = main.getState();
  assert.notEqual(state.status, "dispatched");
  assert.deepEqual(state.kitchenCoverage, { allocated: 25, unmet: 15 });
  assert.equal(state.plan.totalAllocated, 40, "historical plan remains intact");
  const recalc = main.simulateOffers({ includeSecondWindow: true, betaWithdrawn: true });
  assert.equal(recalc.ok, true, JSON.stringify(recalc).slice(0, 400));
  const plan = main.createRescuePlan();
  assert.equal(plan.ok, true, JSON.stringify(plan).slice(0, 400));
  state = main.getState();
  assert.deepEqual(state.kitchenCoverage, { allocated: 40, unmet: 0 });
  assert.equal(state.plan.totalAllocated, 40);
  const alphaTotal = state.plan.lines
    .filter((l) => l.ngoId === "seva-kitchen-alpha")
    .reduce((s, l) => s + l.quantity, 0);
  assert.equal(alphaTotal, 40);
  const check = main.checkDispatch({ demoOverride: true });
  assert.equal(check.ok, true, JSON.stringify(check).slice(0, 400));
  const dispatched = main.confirmDispatch({
    expectedVersion: state.version, idempotencyKey: "interop-dispatch-1", demoOverride: true,
  });
  assert.equal(dispatched.ok, true, JSON.stringify(dispatched).slice(0, 400));
  assert.ok(dispatched.sly_data?.pickup_code, "pickup code only in sly_data");
  assert.ok(!JSON.stringify(main.getState()).includes(dispatched.sly_data.pickup_code));
  const again = main.confirmDispatch({
    expectedVersion: main.getState().version,
    idempotencyKey: "interop-dispatch-1", demoOverride: true,
  });
  assert.equal(again.ok, true, "idempotent repeat returns original");
  const done = main.markDeliveryCompleted({
    expectedVersion: main.getState().version, idempotencyKey: "interop-complete-1",
  });
  assert.equal(done.ok, true, JSON.stringify(done).slice(0, 300));
});

test("peer stores: Alpha offer, Beta milk rejection + withdrawal, rider offer", () => {
  const batches = [
    { batchId: "B1", quantity: 25, allergens: ["milk", "wheat"], vegetarian: true, category: "cooked-meals" },
    { batchId: "B2", quantity: 10, allergens: [], vegetarian: true, vegan: true, category: "cooked-meals" },
    { batchId: "B3", quantity: 5, allergens: ["sesame"], vegetarian: true, category: "cooked-meals" },
  ];
  const alphaOffer = alpha.evaluateCapacityOffer({ batches, pickupArea: "Indiranagar" });
  assert.equal(alphaOffer.lines.reduce((s, l) => s + l.quantity, 0), 25);
  const betaOffer = beta.evaluateCapacityOffer({ batches, pickupArea: "Indiranagar" });
  assert.equal(betaOffer.lines.reduce((s, l) => s + l.quantity, 0), 15);
  assert.ok(betaOffer.rejections.some((r) => r.batchId === "B1"));
  beta.updateCapacity({ withdrawn: true });
  const withdrawn = beta.evaluateCapacityOffer({ batches, pickupArea: "Indiranagar" });
  assert.equal(withdrawn.lines.reduce((s, l) => s + l.quantity, 0), 0);
  beta.updateCapacity({ withdrawn: false });
  const transport = riders.evaluateTransportOffer(
    { meals: 40, pickupArea: "Indiranagar", needsInsulated: true });
  assert.equal(transport.volunteerId, "aarav");
  assert.ok(transport.rejections.length >= 2);
});

test("bridge actions register with caller policy; writes exact-origin only", async () => {
  for (const site of ["seva-kitchen-alpha", "hope-tiffin-beta", "swiftseva-riders", "rescuemesh"]) {
    const mod = await import(`../../agentified/${site}/bridge/bridge-actions.js`);
    const defs = [];
    await mod.registerActions({ register: (d) => defs.push(d) });
    assert.ok(defs.length >= 1, site);
    for (const def of defs) {
      assert.equal(def.availability, "bridge", `${site} ${def.name}`);
      if (def.effect !== "read") {
        assert.ok(!def.callerOrigins.includes("*"), `${site} ${def.name}`);
        assert.equal(def.callerOrigins.length, 1, `${site} ${def.name} single exact origin`);
        assert.match(def.callerOrigins[0], /^(http:\/\/127\.0\.0\.1:8080|https:\/\/[a-z0-9.-]+)$/);
        assert.equal(def.confirmsInWindow, true);
      }
    }
  }
});

// --- P1 fixes (audit §6 B/K/L/H, §8 private form, §14.4-6) ---

const p1Expires = () => new Date(Date.now() + 20 * 60000).toISOString();
const p1Snapshot = () => JSON.stringify(main.getState());
function p1RecordTransport(offerId = "p1-transport") {
  return main.recordTransportOffer({
    sourceNetworkUrl: "http://127.0.0.1:8083/swiftseva_riders",
    offerId, volunteerId: "aarav", vehicleType: "motorbike",
    capacityMeals: 50, etaMinutes: 18, expiresAt: p1Expires(),
  });
}
function p1RecordAlpha(offerId = "p1-alpha") {
  return main.recordPeerOffer({
    sourceNetworkUrl: "http://localhost:8081/seva_kitchen_alpha",
    ngoId: "seva-kitchen-alpha", offerId,
    lines: [{ batchId: "B1", quantity: 25, windowId: "alpha-window-1" }],
    rejections: [
      { batchId: "B2", quantity: 10, reasons: ["Capacity: no remaining capacity in the available receiving window(s)."] },
      { batchId: "B3", quantity: 5, reasons: ["Capacity: no remaining capacity in the available receiving window(s)."] },
    ],
    expiresAt: p1Expires(),
  });
}

test("P1 privacy: private form cannot GET-leak; values stay out of public state", async () => {
  const { readFile } = await import("node:fs/promises");
  const html = await readFile(new URL("../../agentified/rescuemesh/restaurant.html", import.meta.url), "utf8");
  const appJs = await readFile(new URL("../../agentified/rescuemesh/app.js", import.meta.url), "utf8");
  const formTag = html.match(/<form id="private-form"[^>]*>/)?.[0] || "";
  assert.match(formTag, /method="post"/, "private form must not default to GET");
  assert.ok(!/name="(exactAddress|phone)"/.test(html),
    "private inputs carry no name, so no form submission can serialise them into a URL");
  assert.match(html, /id="private-result" aria-live="polite"/);
  assert.match(appJs, /\$\('private-form'\)[\s\S]{0,200}addEventListener\('submit', \(e\) => \{\s*e\.preventDefault\(\);/,
    "private form submit handler must preventDefault");
  assert.ok(!/console\.(log|info|warn|error)/.test(appJs), "app must not log private values");

  main.resetOperation();
  const sentinelAddress = "SENTINEL-EXACT-ADDRESS-42";
  const sentinelPhone = "+91 98111 22222";
  const saved = main.setPrivateDetails({ exactAddress: sentinelAddress, phone: sentinelPhone });
  assert.equal(saved.ok, true);
  assert.ok(!JSON.stringify(saved).includes(sentinelAddress));
  assert.ok(!JSON.stringify(saved).includes(sentinelPhone));
  const invalid = main.setPrivateDetails({ exactAddress: sentinelAddress, phone: "call-me!!" });
  assert.equal(invalid.ok, false, "invalid phone is refused with feedback, not saved");
  assert.ok(!JSON.stringify(invalid).includes(sentinelAddress));
  main.createListing({ preset: "evening-harvest" });
  main.simulateOffers({});
  const plan = main.createRescuePlan();
  const publicText = JSON.stringify({ state: main.getState(), plan });
  assert.ok(!publicText.includes(sentinelAddress), "exact address in public state/plan/audit");
  assert.ok(!publicText.includes(sentinelPhone), "phone in public state/plan/audit");
  assert.equal(main.setPrivateDetails({ exactAddress: "", phone: "" }).cleared, true);
});

test("P1 case B: insufficient capacity surfaces a labelled partial plan; ack gates dispatch of allocated portion only", () => {
  main.resetOperation();
  main.createListing({ preset: "evening-harvest" });
  assert.equal(p1RecordAlpha().ok, true);
  assert.equal(p1RecordTransport().ok, true);
  const result = main.createRescuePlan();
  assert.equal(result.ok, true, JSON.stringify(result).slice(0, 400));
  assert.equal(result.partial, true);
  assert.equal(result.totalAllocated, 25);
  assert.equal(result.unmetQuantity, 15);
  assert.match(result.label, /Partial plan: 25 of 40/);
  assert.match(result.label, /not a full allocation/);
  assert.deepEqual(result.unmet.map((u) => [u.batchId, u.quantity]), [["B2", 10], ["B3", 5]]);
  assert.match(result.unmet[0].reasons.join(" "), /Capacity/);
  assert.equal(main.getState().plan.partial, true);

  main.recordReservationRef({ ngoId: "seva-kitchen-alpha", reference: "RES-ALPHA-25" });
  main.recordAssignmentRef({ reference: "ASN-RIDE-25" });
  const checkNoAck = main.checkDispatch({});
  assert.equal(checkNoAck.ok, false, "partial dispatch without unmet acknowledgement must fail");
  assert.match(checkNoAck.summaryText, /PARTIAL PLAN/);
  const before = p1Snapshot();
  const refused = main.confirmDispatch({
    expectedVersion: main.getState().version, idempotencyKey: "p1-partial-noack",
  });
  assert.equal(refused.ok, false);
  assert.equal(p1Snapshot(), before, "refused partial dispatch leaves state unchanged");

  const rejected = main.rejectPlan();
  assert.equal(rejected.ok, true);
  assert.equal(rejected.dispatched, false);
  assert.equal(p1Snapshot(), before, "rejecting a partial plan leaves state unchanged");

  const dispatched = main.confirmDispatch({
    expectedVersion: main.getState().version, idempotencyKey: "p1-partial-ack",
    acknowledgeUnmet: true,
  });
  assert.equal(dispatched.ok, true, JSON.stringify(dispatched).slice(0, 400));
  assert.equal(dispatched.partial, true);
  assert.equal(dispatched.totalAllocated, 25);
  assert.equal(dispatched.unmetQuantity, 15);
  assert.equal(dispatched.lines.reduce((s, l) => s + l.quantity, 0), 25,
    "only the allocated portion is dispatched");
  assert.ok(dispatched.lines.every((l) => l.ngoId === "seva-kitchen-alpha"));
  assert.equal(dispatched.lines[0].reservationRef, "RES-ALPHA-25");
  assert.match(dispatched.summary.join(" "), /will NOT be dispatched or delivered/);
  assert.match(main.getState().audit.at(-1).summary, /not dispatched or claimed delivered/);
});

test("P1 case K: no alternative found is an honest no-allocation plan that cannot dispatch", () => {
  main.resetOperation();
  main.createListing({ preset: "evening-harvest" });
  const allRejected = (batchIds) => batchIds.map(([batchId, quantity]) => ({
    batchId, quantity, reasons: ["Withdrawn / no capacity: no alternative covers these meals."],
  }));
  assert.equal(main.recordPeerOffer({
    sourceNetworkUrl: "http://localhost:8081/seva_kitchen_alpha",
    ngoId: "seva-kitchen-alpha", offerId: "p1-alpha-none", lines: [],
    rejections: allRejected([["B1", 25], ["B2", 10], ["B3", 5]]), expiresAt: p1Expires(),
  }).ok, true);
  assert.equal(main.recordPeerOffer({
    sourceNetworkUrl: "http://[::1]:8082/hope_tiffin_beta",
    ngoId: "hope-tiffin-beta", offerId: "p1-beta-none", lines: [],
    rejections: allRejected([["B1", 25], ["B2", 10], ["B3", 5]]), expiresAt: p1Expires(),
  }).ok, true);
  assert.equal(p1RecordTransport("p1-transport-none").ok, true);
  const result = main.createRescuePlan();
  assert.equal(result.ok, true, JSON.stringify(result).slice(0, 400));
  assert.equal(result.partial, true);
  assert.equal(result.totalAllocated, 0);
  assert.equal(result.unmetQuantity, 40);
  assert.match(result.label, /No allocation: 0 of 40/);
  assert.match(result.label, /cannot be dispatched/);
  assert.ok(result.unmet.every((u) => u.reasons.length >= 1));

  main.acknowledgeUnmet({ acknowledged: true });
  main.recordAssignmentRef({ reference: "ASN-NONE" });
  assert.equal(main.checkDispatch({ acknowledgeUnmet: true }).ok, false,
    "acknowledgement cannot make a zero-allocation plan dispatchable");
  const before = p1Snapshot();
  const refused = main.confirmDispatch({
    expectedVersion: main.getState().version, idempotencyKey: "p1-none",
    acknowledgeUnmet: true,
  });
  assert.equal(refused.ok, false);
  assert.equal(p1Snapshot(), before);
  assert.notEqual(main.getState().status, "dispatched");
});

test("P1 case L: human rejects recovery — state unchanged, old plan cannot dispatch", () => {
  main.resetOperation();
  assert.equal(main.startDemo().ok, true);
  assert.equal(main.triggerRecovery({ event: "beta-withdrawn", simulated: true }).ok, true);
  const before = p1Snapshot();
  const rejected = main.rejectPlan();
  assert.equal(rejected.ok, true);
  assert.equal(rejected.dispatched, false);
  assert.equal(p1Snapshot(), before, "rejecting recovery leaves state exactly unchanged");
  const refused = main.confirmDispatch({
    expectedVersion: main.getState().version, idempotencyKey: "p1-reject-recovery",
    demoOverride: true, acknowledgeUnmet: true,
  });
  assert.equal(refused.ok, false, "broken pre-recovery plan must not dispatch");
  assert.equal(p1Snapshot(), before);
  // Recovery itself still works afterwards: Alpha second window replans 40/40.
  main.simulateOffers({ includeSecondWindow: true, betaWithdrawn: true });
  const replanned = main.createRescuePlan();
  assert.equal(replanned.ok, true);
  assert.equal(replanned.partial, false);
  assert.equal(replanned.totalAllocated, 40);
});

test("P1 approval gate: dispatch without a current approved plan is refused, state unchanged", () => {
  main.resetOperation();
  main.createListing({ preset: "evening-harvest" });
  let before = p1Snapshot();
  let refused = main.confirmDispatch({
    expectedVersion: main.getState().version, idempotencyKey: "p1-no-plan", demoOverride: true,
  });
  assert.equal(refused.ok, false, "no plan awaiting approval, no dispatch");
  assert.match(refused.reason, /awaiting approval/);
  assert.equal(p1Snapshot(), before);

  assert.equal(main.startDemo().ok, true);
  before = p1Snapshot();
  refused = main.confirmDispatch({ expectedVersion: 9999, idempotencyKey: "p1-stale", demoOverride: true });
  assert.equal(refused.ok, false, "stale version refused");
  assert.equal(p1Snapshot(), before);
  refused = main.confirmDispatch({ expectedVersion: main.getState().version, demoOverride: true });
  assert.equal(refused.ok, false, "missing idempotency key refused");
  assert.equal(p1Snapshot(), before);
  const earlyComplete = main.markDeliveryCompleted({
    expectedVersion: main.getState().version, idempotencyKey: "p1-early-complete",
  });
  assert.equal(earlyComplete.ok, false, "completion before dispatch/approval refused");
  assert.equal(p1Snapshot(), before);
});

test("P1 case H: peer unreachable/timeout/invalid reply — honest refusal, no fabricated offer", async () => {
  const { fetchPeerManifest } = await import("../../agentified/rescuemesh/js/explorer.js");
  const { peerManifestVerdict } = await import("../../agentified/rescuemesh/app.js");
  const peer = {
    id: "seva-kitchen-alpha", name: "Seva Kitchen", role: "NGO Alpha",
    networkUrl: "http://localhost:8081/seva_kitchen_alpha", pageUrl: "http://localhost:8081/",
  };
  main.resetOperation();
  main.createListing({ preset: "evening-harvest" });
  const before = p1Snapshot();
  const originalFetch = globalThis.fetch;
  const cases = [
    ["unreachable", async () => { throw new TypeError("fetch failed"); }, /unreachable/],
    ["timeout", async () => {
      const err = new Error("aborted"); err.name = "AbortError"; throw err;
    }, /timed out/],
    ["http error", async () => ({ ok: false, status: 503, json: async () => ({}) }), /HTTP 503/],
    ["invalid json", async () => ({
      ok: true, status: 200, json: async () => { throw new SyntaxError("bad json"); },
    }), /unreachable|invalid/],
    ["invalid manifest shape", async () => ({
      ok: true, status: 200, json: async () => ({ hello: "not a manifest" }),
    }), /invalid reply/],
  ];
  try {
    for (const [label, stub, pattern] of cases) {
      globalThis.fetch = stub;
      const result = await fetchPeerManifest(peer);
      const verdict = peerManifestVerdict(result);
      assert.equal(verdict.ok, false, label);
      assert.match(verdict.error, pattern, label);
    }
    // A well-formed manifest is the only reachable verdict.
    globalThis.fetch = async (url) => ({
      ok: true, status: 200,
      json: async () => (String(url).endsWith("agent-manifest.json")
        ? { networks: [{ name: "seva_kitchen_alpha", front_man: "seva_front" }] }
        : { tools: [] }),
    });
    const good = peerManifestVerdict(await fetchPeerManifest(peer));
    assert.equal(good.ok, true);
    assert.equal(good.networkName, "seva_kitchen_alpha");
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.equal(p1Snapshot(), before, "failed peer contact changes no state");
  assert.deepEqual(main.getState().offers, [], "no offer fabricated from a failed peer");
  assert.equal(main.createRescuePlan().ok, false,
    "with no peer offers recorded, planning refuses instead of inventing one");
});

test("P1 duplicates: offerId and reservation/assignment refs are idempotent", () => {
  main.resetOperation();
  main.createListing({ preset: "evening-harvest" });
  assert.equal(p1RecordAlpha("p1-dup-alpha").ok, true);
  let before = p1Snapshot();
  const duplicate = p1RecordAlpha("p1-dup-alpha");
  assert.equal(duplicate.ok, true);
  assert.equal(duplicate.duplicate, true);
  assert.equal(p1Snapshot(), before, "duplicate offerId is a no-op");
  const conflicting = main.recordPeerOffer({
    sourceNetworkUrl: "http://localhost:8081/seva_kitchen_alpha",
    ngoId: "seva-kitchen-alpha", offerId: "p1-dup-alpha",
    lines: [{ batchId: "B2", quantity: 10, windowId: "alpha-window-1" }],
    rejections: [], expiresAt: p1Expires(),
  });
  assert.equal(conflicting.ok, false, "same offerId with different lines refuses");
  assert.equal(p1Snapshot(), before);

  assert.equal(p1RecordTransport("p1-dup-transport").ok, true);
  before = p1Snapshot();
  assert.equal(p1RecordTransport("p1-dup-transport").duplicate, true);
  assert.equal(p1Snapshot(), before, "duplicate transport offerId is a no-op");

  main.recordReservationRef({ ngoId: "seva-kitchen-alpha", reference: "RES-DUP" });
  main.recordAssignmentRef({ reference: "ASN-DUP" });
  before = p1Snapshot();
  assert.equal(main.recordReservationRef(
    { ngoId: "seva-kitchen-alpha", reference: "RES-DUP" }).duplicate, true);
  assert.equal(main.recordAssignmentRef({ reference: "ASN-DUP" }).duplicate, true);
  assert.equal(p1Snapshot(), before, "duplicate commitment refs are no-ops");
});

test("P1 partial: no usable transport surfaces a partial plan and blocks dispatch", () => {
  main.resetOperation();
  main.createListing({ preset: "evening-harvest" });
  main.simulateOffers({ volunteerUnavailable: true });
  const result = main.createRescuePlan();
  assert.equal(result.ok, true, JSON.stringify(result).slice(0, 400));
  assert.equal(result.partial, true);
  assert.equal(result.totalAllocated, 40);
  assert.equal(result.plan.transport, null, "unusable rider is not dressed up as assigned");
  assert.match(result.label, /no usable transport/);
  assert.equal(main.checkDispatch({ demoOverride: true }).ok, false);
  const before = p1Snapshot();
  assert.equal(main.confirmDispatch({
    expectedVersion: main.getState().version, idempotencyKey: "p1-no-transport",
    demoOverride: true,
  }).ok, false);
  assert.equal(p1Snapshot(), before);
});
