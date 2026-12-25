// Unit tests for the RescueMesh shared deterministic core
// (shared/demo-data.js + shared/core.js). All clocks are injected; the
// Operation Evening Harvest scenario is: 40 vegetarian meals as
// B1 25 (milk, wheat) + B2 10 dairy-free + B3 5 (sesame); NGO Alpha offers
// 25 initially (second window recovery-only), NGO Beta accepts B2+B3 = 15
// and rejects B1 for milk, and Aarav carries the 40 insulated meals.

import test from "node:test";
import assert from "node:assert/strict";

import {
  BATCH_CATALOG,
  DEMO_LABEL,
  NGO_ALPHA,
  NGO_BETA,
  PEERS,
  PICKUP,
  VOLUNTEERS,
  eveningHarvestBatches,
} from "../../shared/demo-data.js";
import {
  ALLERGENS,
  allocatePlan,
  auditEvent,
  evaluateBatchSafety,
  evaluateCapacityOffer,
  evaluateTransportOffer,
  formatTime,
  makeId,
  validateRecordedOffer,
  validateTransportOffer,
} from "../../shared/core.js";

const NOW = new Date("2026-12-25T19:00:00+05:30");
const minutesFrom = (base, minutes) => new Date(base.getTime() + minutes * 60000).toISOString();
const clone = (value) => structuredClone(value);

function capacityRequest(batches, overrides = {}) {
  return {
    batches: batches.map((batch) => ({
      batchId: batch.batchId,
      quantity: batch.quantityMeals,
      allergens: [...batch.allergens],
      vegetarian: batch.vegetarian,
      vegan: batch.vegan,
      category: batch.category,
    })),
    pickupArea: PICKUP.area,
    collectionDeadline: batches[0]?.collectionDeadline,
    ...overrides,
  };
}

function eveningHarvestOffers(now = NOW) {
  const batches = eveningHarvestBatches(now);
  const alphaOffer = evaluateCapacityOffer(NGO_ALPHA, capacityRequest(batches), now);
  const betaOffer = evaluateCapacityOffer(NGO_BETA, capacityRequest(batches), now);
  const transportOffer = evaluateTransportOffer(
    VOLUNTEERS,
    { meals: 40, pickupArea: PICKUP.area, needsInsulated: true, destinationAreas: [NGO_ALPHA.area, NGO_BETA.area] },
    now,
  );
  return { batches, alphaOffer, betaOffer, transportOffer };
}

// --- demo data shape ---

test("demo data: Evening Harvest batches total 40 with distinct deadlines", () => {
  const batches = eveningHarvestBatches(NOW);
  assert.deepEqual(
    batches.map((b) => [b.batchId, b.quantityMeals]),
    [["B1", 25], ["B2", 10], ["B3", 5]],
  );
  assert.equal(batches.reduce((sum, b) => sum + b.quantityMeals, 0), 40);
  for (const batch of batches) {
    assert.equal(batch.id, batch.batchId);
    assert.equal(batch.preparedAt, minutesFrom(NOW, -60));
    assert.equal(batch.collectionDeadline, minutesFrom(NOW, 90));
    assert.equal(batch.verifiedSafeUseDeadline, minutesFrom(NOW, 150));
    assert.equal(batch.safetyVerification.status, "declared");
    assert.equal(batch.packaging.sealed, true);
    assert.equal(batch.demo, true);
    assert.equal(batch.pickup.area, PICKUP.area);
  }
  assert.deepEqual(batches[0].allergens, ["milk", "wheat"]);
  assert.deepEqual(batches[1].allergens, []);
  assert.equal(batches[1].vegan, true);
  assert.deepEqual(batches[2].allergens, ["sesame"]);
  assert.match(DEMO_LABEL, /Synthetic demo data/);
  assert.equal(BATCH_CATALOG.length, 3);
});

test("demo data: profiles, volunteers, and peers match the scenario", () => {
  assert.equal(NGO_ALPHA.id, "seva-kitchen-alpha");
  assert.equal(NGO_ALPHA.capacityTotal, 40);
  assert.deepEqual(NGO_ALPHA.windows.map((w) => w.capacity), [25, 15]);
  assert.equal(NGO_ALPHA.windows[1].opensAfterRecoveryOnly, true);
  assert.equal(NGO_BETA.id, "hope-tiffin-beta");
  assert.equal(NGO_BETA.capacityTotal, 15);
  assert.deepEqual(NGO_BETA.allergenRestrictions, ["milk", "peanut"]);

  const byId = Object.fromEntries(VOLUNTEERS.map((v) => [v.id, v]));
  assert.deepEqual(
    [byId.aarav.capacityMeals, byId.aarav.insulatedBox, byId.aarav.etaMinutes, byId.aarav.available],
    [50, true, 18, true],
  );
  assert.equal(byId.meera.capacityMeals, 20);
  assert.equal(byId.rohan.insulatedBox, false);
  assert.deepEqual([byId.sana.capacityMeals, byId.sana.insulatedBox, byId.sana.available], [40, true, false]);

  assert.deepEqual(
    PEERS.map((p) => p.networkUrl),
    [
      "http://127.0.0.1:8080/rescuemesh_coordinator",
      "http://localhost:8081/seva_kitchen_alpha",
      "http://[::1]:8082/hope_tiffin_beta",
      "http://127.0.0.1:8083/swiftseva_riders",
    ],
  );
});

// --- safety gate ---

test("safety: Evening Harvest batches pass with deadline semantics stated", () => {
  for (const batch of eveningHarvestBatches(NOW)) {
    const result = evaluateBatchSafety(batch, NOW);
    assert.equal(result.ok, true, result.reasons.join(" "));
    assert.equal(result.batchId, batch.batchId);
    assert.equal(result.collectionDeadline, minutesFrom(NOW, 90));
    assert.equal(result.verifiedSafeUseDeadline, minutesFrom(NOW, 150));
    assert.match(result.note, /never inferred from a countdown/);
  }
});

test("safety: past collection deadline refuses even if safe-use deadline is future", () => {
  const [batch] = eveningHarvestBatches(NOW);
  const result = evaluateBatchSafety(
    { ...batch, collectionDeadline: minutesFrom(NOW, -5) },
    NOW,
  );
  assert.equal(result.ok, false);
  assert.equal(result.checks.collectionDeadlineOpen, false);
  assert.equal(result.checks.verifiedSafeUseDeadlineOpen, true);
  assert.match(result.reasons.join(" "), /Collection deadline .* has passed/);
});

test("safety: past verified safe-use deadline refuses even if collection is future", () => {
  const [batch] = eveningHarvestBatches(NOW);
  const result = evaluateBatchSafety(
    { ...batch, verifiedSafeUseDeadline: minutesFrom(NOW, -5) },
    NOW,
  );
  assert.equal(result.ok, false);
  assert.equal(result.checks.verifiedSafeUseDeadlineOpen, false);
  assert.equal(result.checks.collectionDeadlineOpen, true);
  assert.match(result.reasons.join(" "), /Verified safe-use deadline .* has passed/);
});

test("safety: missing verified safe-use deadline or unknown verification refuses", () => {
  const [batch] = eveningHarvestBatches(NOW);
  const missing = evaluateBatchSafety({ ...batch, verifiedSafeUseDeadline: null }, NOW);
  assert.equal(missing.ok, false);
  assert.match(missing.reasons.join(" "), /Verified safe-use deadline is missing/);

  const unknown = evaluateBatchSafety(
    { ...batch, safetyVerification: { status: "unknown" } },
    NOW,
  );
  assert.equal(unknown.ok, false);
  assert.match(unknown.reasons.join(" "), /verification status is unknown/i);
});

test("safety: unknown allergens and missing allergen declaration refuse", () => {
  const [batch] = eveningHarvestBatches(NOW);
  const unknown = evaluateBatchSafety({ ...batch, allergens: ["unknown"] }, NOW);
  assert.equal(unknown.ok, false);
  assert.equal(unknown.checks.allergensKnown, false);

  const missing = evaluateBatchSafety({ ...batch, allergens: undefined }, NOW);
  assert.equal(missing.ok, false);
  assert.equal(missing.checks.allergensDeclared, false);
  assert.match(missing.reasons.join(" "), /Allergen declaration is missing/);

  // An empty list is a declaration of "none", not a missing declaration.
  assert.equal(evaluateBatchSafety({ ...batch, allergens: [] }, NOW).ok, true);
});

test("safety: unsealed packaging refuses", () => {
  const [batch] = eveningHarvestBatches(NOW);
  const result = evaluateBatchSafety(
    { ...batch, packaging: { sealed: false, containerType: "open trays" } },
    NOW,
  );
  assert.equal(result.ok, false);
  assert.equal(result.checks.packagingSealed, false);
});

test("safety: hot food below 60C, missing records, and room storage refuse", () => {
  const [batch] = eveningHarvestBatches(NOW);

  const cold = evaluateBatchSafety(
    {
      ...batch,
      storage: { ...batch.storage, temperatureRecords: [{ at: minutesFrom(NOW, -10), celsius: 45 }] },
    },
    NOW,
  );
  assert.equal(cold.ok, false);
  assert.match(cold.reasons.join(" "), /below the 60°C minimum/);

  const noRecord = evaluateBatchSafety(
    { ...batch, storage: { ...batch.storage, temperatureRecords: [] } },
    NOW,
  );
  assert.equal(noRecord.ok, false);
  assert.match(noRecord.reasons.join(" "), /No temperature record/);

  const room = evaluateBatchSafety(
    { ...batch, storage: { required: "room", history: [], temperatureRecords: [] } },
    NOW,
  );
  assert.equal(room.ok, false);
  assert.match(room.reasons.join(" "), /room temperature/);
});

test("safety: chilled food above 5C refuses, at 5C passes", () => {
  const [batch] = eveningHarvestBatches(NOW);
  const chilled = (celsius) => ({
    ...batch,
    storage: {
      required: "chilled",
      history: [],
      temperatureRecords: [{ at: minutesFrom(NOW, -10), celsius }],
    },
  });
  assert.equal(evaluateBatchSafety(chilled(8), NOW).ok, false);
  assert.equal(evaluateBatchSafety(chilled(5), NOW).ok, true);
});

test("safety: missing or future preparation time refuses", () => {
  const [batch] = eveningHarvestBatches(NOW);
  assert.equal(evaluateBatchSafety({ ...batch, preparedAt: null }, NOW).ok, false);
  const future = evaluateBatchSafety({ ...batch, preparedAt: minutesFrom(NOW, 30) }, NOW);
  assert.equal(future.ok, false);
  assert.match(future.reasons.join(" "), /in the future/);
});

test("safety: ALLERGENS enum covers the required values", () => {
  for (const allergen of [
    "unknown", "milk", "wheat", "peanut", "sesame", "egg", "soy",
    "tree-nuts", "fish", "shellfish", "mustard", "celery", "gluten",
  ]) {
    assert.ok(ALLERGENS.includes(allergen), allergen);
  }
});

// --- capacity offers ---

test("capacity: Alpha initially offers B1x25 only, second window stays closed", () => {
  const batches = eveningHarvestBatches(NOW);
  const offer = evaluateCapacityOffer(NGO_ALPHA, capacityRequest(batches), NOW);
  assert.equal(offer.ok, true);
  assert.equal(offer.ngoId, "seva-kitchen-alpha");
  assert.deepEqual(offer.lines, [
    { batchId: "B1", quantity: 25, windowId: "alpha-window-1", windowLabel: "First receiving window" },
  ]);
  assert.equal(offer.acceptedQuantity, 25);
  assert.deepEqual(
    offer.rejections.map((r) => [r.batchId, r.quantity]),
    [["B2", 10], ["B3", 5]],
  );
  assert.match(offer.rejections[0].reasons.join(" "), /Capacity/);
  assert.equal(offer.provenance, "peer-evaluated");
  assert.equal(offer.issuedAt, NOW.toISOString());
  assert.equal(offer.expiresAt, minutesFrom(NOW, 30));
  assert.match(offer.summary, /B1×25/);
});

test("capacity: Beta accepts B2+B3=15 and rejects B1 for milk", () => {
  const batches = eveningHarvestBatches(NOW);
  const offer = evaluateCapacityOffer(NGO_BETA, capacityRequest(batches), NOW);
  assert.equal(offer.ok, true);
  assert.deepEqual(
    offer.lines.map((line) => [line.batchId, line.quantity, line.windowId]),
    [["B2", 10, "beta-window-1"], ["B3", 5, "beta-window-1"]],
  );
  assert.equal(offer.acceptedQuantity, 15);
  assert.equal(offer.rejections.length, 1);
  assert.equal(offer.rejections[0].batchId, "B1");
  assert.equal(offer.rejections[0].quantity, 25);
  assert.match(offer.rejections[0].reasons.join(" "), /does not accept batches containing milk/);
});

test("capacity: recovery re-ask opens Alpha second window for B2+B3", () => {
  const batches = eveningHarvestBatches(NOW);
  const [, b2, b3] = batches;
  // Window 1 already holds the reserved B1x25 from plan v1.
  const offer = evaluateCapacityOffer(
    NGO_ALPHA,
    capacityRequest([b2, b3], {
      includeSecondWindow: true,
      reservedByWindow: { "alpha-window-1": 25 },
    }),
    NOW,
  );
  assert.deepEqual(
    offer.lines.map((line) => [line.batchId, line.quantity, line.windowId]),
    [["B2", 10, "alpha-window-2"], ["B3", 5, "alpha-window-2"]],
  );
  assert.equal(offer.acceptedQuantity, 15);
  assert.deepEqual(offer.rejections, []);

  // Naming the recovery window directly works too.
  const byWindowId = evaluateCapacityOffer(
    NGO_ALPHA,
    capacityRequest([b2, b3], { windowIds: ["alpha-window-2"] }),
    NOW,
  );
  assert.equal(byWindowId.acceptedQuantity, 15);
  assert.ok(byWindowId.lines.every((line) => line.windowId === "alpha-window-2"));
});

test("capacity: withdrawn kitchen rejects everything with withdrawn reason", () => {
  const batches = eveningHarvestBatches(NOW);
  const offer = evaluateCapacityOffer(
    { ...clone(NGO_BETA), withdrawn: true },
    capacityRequest(batches),
    NOW,
  );
  assert.equal(offer.ok, true);
  assert.deepEqual(offer.lines, []);
  assert.equal(offer.acceptedQuantity, 0);
  assert.equal(offer.rejections.length, 3);
  assert.ok(offer.rejections.every((r) => /Withdrawn/.test(r.reasons.join(" "))));
});

test("capacity: partial allocation splits line and remainder rejection", () => {
  const batches = eveningHarvestBatches(NOW);
  const offer = evaluateCapacityOffer(
    NGO_BETA,
    capacityRequest(batches.slice(1), { reservedByWindow: { "beta-window-1": 10 } }),
    NOW,
  );
  // Only 5 of Beta's 15 remain: B2 gets 5, the other 5 + B3 are rejected.
  assert.deepEqual(offer.lines.map((l) => [l.batchId, l.quantity]), [["B2", 5]]);
  assert.deepEqual(
    offer.rejections.map((r) => [r.batchId, r.quantity]),
    [["B2", 5], ["B3", 5]],
  );
});

test("capacity: category, dietary, and unknown-allergen batches are rejected whole", () => {
  const request = {
    batches: [
      { batchId: "X1", quantity: 5, category: "raw-produce", allergens: [], vegetarian: true, vegan: true },
      { batchId: "X2", quantity: 5, category: "cooked-meals", allergens: [], vegetarian: false, vegan: false },
      { batchId: "X3", quantity: 5, category: "cooked-meals", allergens: ["unknown"], vegetarian: true, vegan: false },
    ],
    pickupArea: PICKUP.area,
  };
  const offer = evaluateCapacityOffer(NGO_ALPHA, request, NOW);
  assert.deepEqual(offer.lines, []);
  assert.match(offer.rejections[0].reasons.join(" "), /Category not accepted/);
  assert.match(offer.rejections[1].reasons.join(" "), /non-vegetarian/);
  assert.match(offer.rejections[2].reasons.join(" "), /Unknown allergens/);
});

test("capacity: offer ids are deterministic for identical request and now", () => {
  const batches = eveningHarvestBatches(NOW);
  const first = evaluateCapacityOffer(NGO_ALPHA, capacityRequest(batches), NOW);
  const second = evaluateCapacityOffer(NGO_ALPHA, capacityRequest(batches), NOW);
  assert.equal(first.offerId, second.offerId);
  const later = evaluateCapacityOffer(NGO_ALPHA, capacityRequest(batches), new Date(NOW.getTime() + 60000));
  assert.notEqual(first.offerId, later.offerId);
});

// --- transport offers ---

test("transport: Aarav chosen for 40 insulated, others rejected with reasons", () => {
  const offer = evaluateTransportOffer(
    VOLUNTEERS,
    { meals: 40, pickupArea: PICKUP.area, needsInsulated: true },
    NOW,
  );
  assert.equal(offer.ok, true);
  assert.equal(offer.volunteerId, "aarav");
  assert.equal(offer.firstName, "Aarav");
  assert.deepEqual(offer.lines, [{ quantity: 40 }]);
  assert.equal(offer.expiresAt, minutesFrom(NOW, 30));

  const rejectionFor = (id) => offer.rejections.find((r) => r.volunteerId === id);
  assert.match(rejectionFor("meera").reasons.join(" "), /Capacity: can carry 20/);
  assert.match(rejectionFor("rohan").reasons.join(" "), /No insulated box/);
  assert.match(rejectionFor("sana").reasons.join(" "), /unavailable/);
});

test("transport: Sana is the backup when Aarav is unavailable", () => {
  const roster = VOLUNTEERS.map((v) => ({
    ...clone(v),
    available: v.id === "aarav" ? false : v.id === "sana" ? true : v.available,
  }));
  const offer = evaluateTransportOffer(roster, { meals: 40, needsInsulated: true }, NOW);
  assert.equal(offer.ok, true);
  assert.equal(offer.volunteerId, "sana");
  assert.equal(offer.capacityMeals, 40);
});

test("transport: no eligible volunteer is an honest ok:false offer", () => {
  const roster = VOLUNTEERS.map((v) => ({ ...clone(v), available: false }));
  const offer = evaluateTransportOffer(roster, { meals: 40, needsInsulated: true }, NOW);
  assert.equal(offer.ok, false);
  assert.equal(offer.volunteerId, null);
  assert.deepEqual(offer.lines, []);
  assert.match(offer.summary, /no eligible volunteer/i);
});

// --- allocation ---

test("allocation: Evening Harvest plan v1 allocates 25 + 15 = 40 with Aarav", () => {
  const { batches, alphaOffer, betaOffer, transportOffer } = eveningHarvestOffers();
  const plan = allocatePlan({ batches, offers: [alphaOffer, betaOffer], transportOffer, now: NOW });
  assert.equal(plan.ok, true, plan.reasons.join(" "));
  assert.equal(plan.totalAllocated, 40);
  assert.equal(plan.totalMeals, 40);
  assert.deepEqual(plan.unmet, []);
  assert.deepEqual(
    plan.lines.map((line) => [line.batchId, line.ngoId, line.quantity]),
    [
      ["B1", "seva-kitchen-alpha", 25],
      ["B2", "hope-tiffin-beta", 10],
      ["B3", "hope-tiffin-beta", 5],
    ],
  );
  assert.equal(plan.transport.volunteerId, "aarav");
  assert.ok(plan.scores.length >= 3);
  assert.ok(plan.scores.every((s) => typeof s.score === "number" && Array.isArray(s.reasons)));
});

test("allocation: Rescue Recovery after Beta withdrawal replans B2+B3 to Alpha window 2", () => {
  const { batches, alphaOffer, transportOffer } = eveningHarvestOffers();
  const withdrawnBeta = evaluateCapacityOffer(
    { ...clone(NGO_BETA), withdrawn: true },
    capacityRequest(batches),
    NOW,
  );
  const broken = allocatePlan({
    batches,
    offers: [alphaOffer, withdrawnBeta],
    transportOffer,
    now: NOW,
  });
  assert.equal(broken.ok, false);
  assert.equal(broken.totalAllocated, 25);
  assert.deepEqual(
    broken.unmet.map((u) => [u.batchId, u.quantity]),
    [["B2", 10], ["B3", 5]],
  );

  const [, b2, b3] = batches;
  const recoveryOffer = evaluateCapacityOffer(
    NGO_ALPHA,
    capacityRequest([b2, b3], {
      includeSecondWindow: true,
      reservedByWindow: { "alpha-window-1": 25 },
    }),
    NOW,
  );
  const recovered = allocatePlan({
    batches,
    offers: [alphaOffer, recoveryOffer],
    transportOffer,
    now: NOW,
  });
  assert.equal(recovered.ok, true, recovered.reasons.join(" "));
  assert.equal(recovered.totalAllocated, 40);
  assert.deepEqual(
    recovered.lines.map((line) => [line.batchId, line.ngoId, line.windowId]),
    [
      ["B1", "seva-kitchen-alpha", "alpha-window-1"],
      ["B2", "seva-kitchen-alpha", "alpha-window-2"],
      ["B3", "seva-kitchen-alpha", "alpha-window-2"],
    ],
  );
});

test("allocation: double allocation across offers is prevented and explained", () => {
  const { batches, alphaOffer, transportOffer } = eveningHarvestOffers();
  const duplicate = { ...clone(alphaOffer), offerId: "offer-duplicate" };
  const plan = allocatePlan({
    batches,
    offers: [alphaOffer, duplicate],
    transportOffer,
    now: NOW,
  });
  const b1Allocated = plan.lines
    .filter((line) => line.batchId === "B1")
    .reduce((sum, line) => sum + line.quantity, 0);
  assert.equal(b1Allocated, 25);
  assert.match(plan.reasons.join(" "), /Double allocation prevented/);
});

test("allocation: expired offers are ignored with a reason, leaving meals unmet", () => {
  const { batches, alphaOffer, betaOffer, transportOffer } = eveningHarvestOffers();
  const later = new Date(NOW.getTime() + 31 * 60000); // offers live 30 min
  const plan = allocatePlan({
    batches,
    offers: [alphaOffer, betaOffer],
    transportOffer,
    now: later,
  });
  assert.equal(plan.ok, false);
  assert.equal(plan.totalAllocated, 0);
  assert.equal(plan.unmet.reduce((sum, u) => sum + u.quantity, 0), 40);
  assert.match(plan.reasons.join(" "), /expired .* and was ignored/);
  assert.equal(plan.transport, null);
});

test("allocation: unsafe batch gets no lines even when an offer promises it", () => {
  const { batches, alphaOffer, betaOffer, transportOffer } = eveningHarvestOffers();
  const unsafeBatches = batches.map((batch) =>
    batch.batchId === "B1"
      ? { ...batch, packaging: { sealed: false, containerType: "open trays" } }
      : batch,
  );
  const plan = allocatePlan({
    batches: unsafeBatches,
    offers: [alphaOffer, betaOffer],
    transportOffer,
    now: NOW,
  });
  assert.equal(plan.ok, false);
  assert.equal(plan.lines.some((line) => line.batchId === "B1"), false);
  assert.equal(plan.totalAllocated, 15);
  const unmetB1 = plan.unmet.find((u) => u.batchId === "B1");
  assert.equal(unmetB1.quantity, 25);
  assert.match(unmetB1.reasons.join(" "), /not sealed/);
});

test("allocation: invalidated offers and missing transport keep ok false", () => {
  const { batches, alphaOffer, betaOffer } = eveningHarvestOffers();
  const invalidatedBeta = { ...clone(betaOffer), status: "invalidated" };
  const plan = allocatePlan({ batches, offers: [alphaOffer, invalidatedBeta], now: NOW });
  assert.equal(plan.ok, false);
  assert.equal(plan.totalAllocated, 25);
  assert.equal(plan.transport, null);
  assert.match(plan.reasons.join(" "), /invalidated\/withdrawn/);
});

// --- recorded offers ---

test("recorded offer: a faithful Beta transcription validates as agent-reported", () => {
  const batches = eveningHarvestBatches(NOW);
  const result = validateRecordedOffer(
    {
      sourceNetworkUrl: "http://[::1]:8082/hope_tiffin_beta",
      ngoId: "hope-tiffin-beta",
      offerId: "offer-hope-tiffin-beta-1234abcd",
      lines: [
        { batchId: "B2", quantity: 10, windowId: "beta-window-1" },
        { batchId: "B3", quantity: 5, windowId: "beta-window-1" },
      ],
      rejections: [{ batchId: "B1", quantity: 25, reasons: ["milk restriction"] }],
      expiresAt: minutesFrom(NOW, 30),
    },
    batches,
    NOW,
  );
  assert.equal(result.ok, true, result.reason);
  assert.equal(result.offer.provenance, "agent-reported");
  assert.equal(result.offer.verified, false);
  assert.equal(result.offer.ngoName, "Hope Tiffin Trust");
  assert.equal(result.offer.acceptedQuantity, 15);
});

test("recorded offer: Beta promising milk batch B1 is refused", () => {
  const batches = eveningHarvestBatches(NOW);
  const result = validateRecordedOffer(
    {
      sourceNetworkUrl: "http://[::1]:8082/hope_tiffin_beta",
      ngoId: "hope-tiffin-beta",
      offerId: "offer-fabricated",
      lines: [{ batchId: "B1", quantity: 15, windowId: "beta-window-1" }],
      rejections: [],
      expiresAt: minutesFrom(NOW, 30),
    },
    batches,
    NOW,
  );
  assert.equal(result.ok, false);
  assert.match(result.reason, /incompatible with Hope Tiffin Trust/);
  assert.match(result.reason, /milk/);
});

test("recorded offer: over-quantity, unknown batch, and bad quantities refuse", () => {
  const batches = eveningHarvestBatches(NOW);
  const base = {
    sourceNetworkUrl: "http://localhost:8081/seva_kitchen_alpha",
    ngoId: "seva-kitchen-alpha",
    offerId: "offer-x",
    rejections: [],
    expiresAt: minutesFrom(NOW, 30),
  };
  const over = validateRecordedOffer(
    { ...base, lines: [{ batchId: "B1", quantity: 26 }] },
    batches,
    NOW,
  );
  assert.equal(over.ok, false);
  assert.match(over.reason, /batch only has 25/);

  const unknownBatch = validateRecordedOffer(
    { ...base, lines: [{ batchId: "B9", quantity: 5 }] },
    batches,
    NOW,
  );
  assert.equal(unknownBatch.ok, false);
  assert.match(unknownBatch.reason, /unknown batch/);

  const fractional = validateRecordedOffer(
    { ...base, lines: [{ batchId: "B1", quantity: 2.5 }] },
    batches,
    NOW,
  );
  assert.equal(fractional.ok, false);
  assert.match(fractional.reason, /positive whole number/);
});

test("recorded offer: expired, unknown NGO, and window overflow refuse", () => {
  const batches = eveningHarvestBatches(NOW);
  const expired = validateRecordedOffer(
    {
      sourceNetworkUrl: "http://localhost:8081/seva_kitchen_alpha",
      ngoId: "seva-kitchen-alpha",
      offerId: "offer-old",
      lines: [{ batchId: "B1", quantity: 25, windowId: "alpha-window-1" }],
      expiresAt: minutesFrom(NOW, -1),
    },
    batches,
    NOW,
  );
  assert.equal(expired.ok, false);
  assert.match(expired.reason, /expired/i);

  const unknownNgo = validateRecordedOffer(
    {
      sourceNetworkUrl: "https://example.invalid/network",
      ngoId: "ngo-gamma",
      offerId: "offer-gamma",
      lines: [{ batchId: "B1", quantity: 25 }],
      expiresAt: minutesFrom(NOW, 30),
    },
    batches,
    NOW,
  );
  assert.equal(unknownNgo.ok, false);
  assert.match(unknownNgo.reason, /Unknown NGO/);

  // B1+B2 = 35 in Alpha's 25-capacity first window cannot be a real offer.
  const windowOverflow = validateRecordedOffer(
    {
      sourceNetworkUrl: "http://localhost:8081/seva_kitchen_alpha",
      ngoId: "seva-kitchen-alpha",
      offerId: "offer-overflow",
      lines: [
        { batchId: "B1", quantity: 25, windowId: "alpha-window-1" },
        { batchId: "B2", quantity: 10, windowId: "alpha-window-1" },
      ],
      expiresAt: minutesFrom(NOW, 30),
    },
    batches,
    NOW,
  );
  assert.equal(windowOverflow.ok, false);
  assert.match(windowOverflow.reason, /above its capacity of 25/);
});

test("recorded offer: an all-rejections (withdrawn) transcription validates", () => {
  const batches = eveningHarvestBatches(NOW);
  const result = validateRecordedOffer(
    {
      sourceNetworkUrl: "http://[::1]:8082/hope_tiffin_beta",
      ngoId: "hope-tiffin-beta",
      offerId: "offer-withdrawn",
      lines: [],
      rejections: batches.map((b) => ({
        batchId: b.batchId,
        quantity: b.quantityMeals,
        reasons: ["Withdrawn"],
      })),
      expiresAt: minutesFrom(NOW, 30),
    },
    batches,
    NOW,
  );
  assert.equal(result.ok, true, result.reason);
  assert.equal(result.offer.acceptedQuantity, 0);
});

// --- purity / helpers ---

test("purity: core functions never mutate profiles, batches, or volunteers", () => {
  const batches = eveningHarvestBatches(NOW);
  const alphaBefore = clone(NGO_ALPHA);
  const betaBefore = clone(NGO_BETA);
  const volunteersBefore = clone(VOLUNTEERS);
  const batchesBefore = clone(batches);

  const { alphaOffer, betaOffer, transportOffer } = eveningHarvestOffers();
  allocatePlan({ batches, offers: [alphaOffer, betaOffer], transportOffer, now: NOW });
  evaluateBatchSafety(batches[0], NOW);
  validateRecordedOffer(
    {
      sourceNetworkUrl: "http://localhost:8081/seva_kitchen_alpha",
      ngoId: "seva-kitchen-alpha",
      offerId: "offer-purity",
      lines: [{ batchId: "B1", quantity: 25, windowId: "alpha-window-1" }],
      expiresAt: minutesFrom(NOW, 30),
    },
    batches,
    NOW,
  );

  assert.deepEqual(NGO_ALPHA, alphaBefore);
  assert.deepEqual(NGO_BETA, betaBefore);
  assert.deepEqual(VOLUNTEERS, volunteersBefore);
  assert.deepEqual(batches, batchesBefore);
});

test("helpers: makeId, auditEvent, and formatTime behave sanely", () => {
  const first = makeId("audit");
  const second = makeId("audit");
  assert.notEqual(first, second);
  assert.match(first, /^audit-\d{4}$/);

  const event = auditEvent(7, "engine", "plan-created", "Plan v1 allocated 40 meals.", NOW);
  assert.deepEqual(event, {
    seq: 7,
    at: NOW.toISOString(),
    actor: "engine",
    type: "plan-created",
    summary: "Plan v1 allocated 40 meals.",
    refs: {},
  });

  assert.match(formatTime(NOW.toISOString()), /\d{1,2}:\d{2}/);
  assert.equal(formatTime("not-a-date"), "unknown time");
  assert.equal(formatTime(null), "unknown time");
});

// --- P1 fixes: null temperature, NGO source pinning, malformed replies ---

test("safety: celsius null (and other non-numeric records) explicitly refuse", () => {
  const [batch] = eveningHarvestBatches(NOW);
  for (const celsius of [null, undefined, "", true, "warm"]) {
    const result = evaluateBatchSafety(
      { ...batch, storage: { ...batch.storage, temperatureRecords: [{ at: minutesFrom(NOW, -10), celsius }] } },
      NOW,
    );
    assert.equal(result.ok, false, `celsius=${String(celsius)} must refuse`);
    assert.equal(result.checks.storageTemperatureSafe, false);
    assert.match(result.reasons.join(" "), /no valid Celsius value/);
  }
});

test("recorded offer: sourceNetworkUrl is pinned to the named NGO network", () => {
  const batches = eveningHarvestBatches(NOW);
  const alphaOffer = {
    ngoId: "seva-kitchen-alpha",
    offerId: "offer-pin",
    lines: [{ batchId: "B1", quantity: 25, windowId: "alpha-window-1" }],
    rejections: [],
    expiresAt: minutesFrom(NOW, 30),
  };
  // Wrong kitchen's network, generic path, and query string all refuse.
  for (const sourceNetworkUrl of [
    "http://[::1]:8082/hope_tiffin_beta",
    "http://localhost:8081/n",
    "http://localhost:8081/seva_kitchen_alpha?exactAddress=secret",
    "http://127.0.0.1:8083/swiftseva_riders",
  ]) {
    const result = validateRecordedOffer({ ...alphaOffer, sourceNetworkUrl }, batches, NOW);
    assert.equal(result.ok, false, sourceNetworkUrl);
    assert.match(result.reason, /does not match|query string/);
  }
  // Host is not pinned (production origins are stamped); network path is.
  const production = validateRecordedOffer(
    { ...alphaOffer, sourceNetworkUrl: "https://seva-kitchen-alpha.example/seva_kitchen_alpha" },
    batches,
    NOW,
  );
  assert.equal(production.ok, true, production.reason);
  // Beta claiming Alpha's network refuses too.
  const beta = validateRecordedOffer(
    {
      sourceNetworkUrl: "http://localhost:8081/seva_kitchen_alpha",
      ngoId: "hope-tiffin-beta",
      offerId: "offer-pin-beta",
      lines: [{ batchId: "B2", quantity: 10, windowId: "beta-window-1" }],
      rejections: [],
      expiresAt: minutesFrom(NOW, 30),
    },
    batches,
    NOW,
  );
  assert.equal(beta.ok, false);
  assert.match(beta.reason, /does not match Hope Tiffin Trust/);
});

test("recorded offer: malformed peer replies refuse without throwing", () => {
  const batches = eveningHarvestBatches(NOW);
  const malformed = [
    null, undefined, "garbage", 42, [], {},
    { ngoId: "seva-kitchen-alpha", lines: "not-an-array" },
    {
      sourceNetworkUrl: "http://localhost:8081/seva_kitchen_alpha",
      ngoId: "seva-kitchen-alpha", offerId: "offer-malformed",
      lines: [null, "B1"], rejections: [null], expiresAt: minutesFrom(NOW, 30),
    },
    {
      sourceNetworkUrl: "http://localhost:8081/seva_kitchen_alpha",
      ngoId: "seva-kitchen-alpha", offerId: "offer-malformed-2",
      lines: [{ batchId: "B1", quantity: "twenty-five" }], expiresAt: "not-a-date",
    },
  ];
  for (const input of malformed) {
    const result = validateRecordedOffer(input, batches, NOW);
    assert.equal(result.ok, false, JSON.stringify(input));
    assert.ok(result.reasons.length >= 1);
  }
  for (const input of [null, undefined, "garbage", [], {}]) {
    const result = validateTransportOffer(input, batches, NOW);
    assert.equal(result.ok, false, JSON.stringify(input));
    assert.ok(result.reasons.length >= 1);
  }
});
