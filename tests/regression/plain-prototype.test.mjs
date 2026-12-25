// Recreated 21-test baseline for the preserved plain prototype.
//
// The original logic-test files were not preserved with the prototype
// (IMPLEMENTATION_PLAN.md section B.1 / I.1), so this suite is a recreation
// against the preserved sources in sites/ — it is NOT claimed to be the
// original test file, and no "21/21" claim is made anywhere except from an
// actual run of this file.
//
// It imports only the preserved prototype modules. Their browser UI is
// DOM-guarded (renderAll returns early when `document` is undefined), so
// App.page methods run in Node. Module state is a singleton per site, so
// the stateful App.page tests run last, in order.

import test from "node:test";
import assert from "node:assert/strict";

import {
  App as MainApp,
  DEMO_NGOS,
  DEMO_RIDERS,
  evaluateSafety,
  scoreNgos,
  scoreRiders,
} from "../../sites/main/app.js";
import { App as SevaApp, evaluateCapacity } from "../../sites/seva-kitchen/app.js";
import { App as RidersApp, evaluateRiders } from "../../sites/swiftseva-riders/app.js";

const NOW = new Date("2026-12-25T19:00:00+05:30");
const minutesFrom = (base, minutes) => new Date(base.getTime() + minutes * 60000).toISOString();

function safeListing(overrides = {}) {
  return {
    dish: "Dal tadka, jeera rice & seasonal sabzi",
    meals: 40,
    dietary: "veg",
    allergens: ["milk", "wheat"],
    cookedAt: minutesFrom(NOW, -45),
    safeUntil: minutesFrom(NOW, 105),
    pickupArea: "Indiranagar, Bengaluru",
    sealed: true,
    temperature: "hot",
    ...overrides,
  };
}

// --- Safety gate (sites/main) ---

test("01 safety: a sealed, hot, declared, in-date listing passes", () => {
  const result = evaluateSafety(safeListing(), NOW);
  assert.equal(result.ok, true);
  assert.deepEqual(result.reasons, []);
  assert.deepEqual(result.checks, {
    notExpired: true,
    allergensDeclared: true,
    sealed: true,
    safeTemperature: true,
  });
});

test("02 safety: an expired listing is refused (expired-preset behaviour)", () => {
  const result = evaluateSafety(
    safeListing({ cookedAt: minutesFrom(NOW, -300), safeUntil: minutesFrom(NOW, -35), meals: 25 }),
    NOW,
  );
  assert.equal(result.ok, false);
  assert.equal(result.checks.notExpired, false);
  assert.match(result.reasons.join(" "), /Expired/);
});

test("03 safety: unknown allergens are refused", () => {
  const result = evaluateSafety(safeListing({ allergens: ["unknown"] }), NOW);
  assert.equal(result.ok, false);
  assert.equal(result.checks.allergensDeclared, false);
  assert.match(result.reasons.join(" "), /Unknown allergens/);
});

test("04 safety: undeclared allergens (empty list) are refused", () => {
  const result = evaluateSafety(safeListing({ allergens: [] }), NOW);
  assert.equal(result.ok, false);
  assert.equal(result.checks.allergensDeclared, false);
  assert.match(result.reasons.join(" "), /Allergens not declared/);
});

test("05 safety: unsealed packaging is refused", () => {
  const result = evaluateSafety(safeListing({ sealed: false }), NOW);
  assert.equal(result.ok, false);
  assert.equal(result.checks.sealed, false);
  assert.match(result.reasons.join(" "), /not sealed/);
});

test("06 safety: room-temperature holding is refused", () => {
  const result = evaluateSafety(safeListing({ temperature: "room" }), NOW);
  assert.equal(result.ok, false);
  assert.equal(result.checks.safeTemperature, false);
  assert.match(result.reasons.join(" "), /room temperature/);
});

test("07 safety: unknown holding temperature is refused", () => {
  const result = evaluateSafety(safeListing({ temperature: "unknown" }), NOW);
  assert.equal(result.ok, false);
  assert.equal(result.checks.safeTemperature, false);
  assert.match(result.reasons.join(" "), /hot-held \(60°C\+\) or chilled/);
});

// --- NGO matching (sites/main) ---

test("08 matching: eligible kitchen ranks first, others keep exact blockers", () => {
  const scored = scoreNgos(safeListing(), DEMO_NGOS, NOW, 18);
  assert.equal(scored[0].id, "seva-kitchen");
  assert.equal(scored[0].eligible, true);
  assert.deepEqual(scored[0].blockers, []);

  const hope = scored.find((ngo) => ngo.id === "hope-tiffin-trust");
  assert.equal(hope.eligible, false);
  assert.match(hope.blockers.join(" "), /Only room for 25 meals; this listing has 40/);

  const annapurna = scored.find((ngo) => ngo.id === "annapurna-hall");
  assert.equal(annapurna.eligible, false);
  assert.match(annapurna.blockers.join(" "), /Does not accept veg food/);
});

test("09 matching: arrival after closing / past safe-until is a blocker", () => {
  const closingSoon = [
    {
      id: "closing-soon",
      name: "Closing Soon Kitchen",
      kind: "demo",
      capacityAvailable: 60,
      accepts: ["veg"],
      distanceKm: 2.4,
      closesInMinutes: 10,
      storage: "Hot-holding",
      demo: true,
    },
  ];
  const [scored] = scoreNgos(safeListing(), closingSoon, NOW, 18);
  assert.equal(scored.eligible, false);
  assert.match(scored.blockers.join(" "), /after this kitchen closes/);
});

// --- Rider matching (sites/main) ---

test("10 riders: capacity and insulation are hard requirements for 40 hot meals", () => {
  const scored = scoreRiders(safeListing(), DEMO_RIDERS);
  assert.equal(scored[0].id, "aarav");
  assert.equal(scored[0].eligible, true);

  const meera = scored.find((rider) => rider.id === "meera");
  assert.equal(meera.eligible, false);
  assert.match(meera.blockers.join(" "), /Can carry 20 meals; this listing has 40/);

  const rohan = scored.find((rider) => rider.id === "rohan");
  assert.equal(rohan.eligible, false);
  assert.match(rohan.blockers.join(" "), /No insulated box/);
});

test("11 riders: insulation is not required when food is not temperature-sensitive", () => {
  const scored = scoreRiders(safeListing({ temperature: "room" }), DEMO_RIDERS);
  const rohan = scored.find((rider) => rider.id === "rohan");
  assert.equal(rohan.eligible, true);
  assert.deepEqual(rohan.blockers, []);
  // Capacity still binds even without the insulation requirement.
  assert.equal(scored.find((rider) => rider.id === "meera").eligible, false);
});

// --- NGO capacity (sites/seva-kitchen) ---

test("12 capacity: a request within room, dietary fit, and timing is accepted", () => {
  const result = evaluateCapacity(
    { availableMeals: 60, accepts: ["veg", "non-veg"], closesInMinutes: 240 },
    { meals: 40, dietary: "veg", arrivalAt: minutesFrom(NOW, 45) },
    NOW,
  );
  assert.equal(result.ok, true);
  assert.deepEqual(result.blockers, []);
  assert.equal(result.availableMeals, 60);
});

test("13 capacity: overflow beyond available room is refused", () => {
  const result = evaluateCapacity(
    { availableMeals: 60, accepts: ["veg", "non-veg"], closesInMinutes: 240 },
    { meals: 80, dietary: "veg", arrivalAt: minutesFrom(NOW, 45) },
    NOW,
  );
  assert.equal(result.ok, false);
  assert.match(result.blockers.join(" "), /Only 60 meals of room left tonight; this request is for 80/);
});

test("14 capacity: dietary mismatch and arrival after closing are blockers", () => {
  const result = evaluateCapacity(
    { availableMeals: 60, accepts: ["veg"], closesInMinutes: 60 },
    { meals: 10, dietary: "non-veg", arrivalAt: minutesFrom(NOW, 180) },
    NOW,
  );
  assert.equal(result.ok, false);
  assert.match(result.blockers.join(" "), /Not accepting non-veg food/);
  assert.match(result.blockers.join(" "), /after closing/);
});

// --- Rider evaluation (sites/swiftseva-riders) ---

const ROSTER = [
  { id: "aarav", name: "Aarav", vehicle: "Motorbike", capacityMeals: 50, insulatedBox: true, etaMinutes: 18, available: true },
  { id: "meera", name: "Meera", vehicle: "Bicycle", capacityMeals: 20, insulatedBox: true, etaMinutes: 12, available: true },
  { id: "rohan", name: "Rohan", vehicle: "Auto-rickshaw", capacityMeals: 80, insulatedBox: false, etaMinutes: 28, available: true },
];

test("15 riders site: best eligible rider chosen, ineligible keep blockers", () => {
  const result = evaluateRiders(ROSTER, { meals: 40, pickupArea: "Indiranagar", needsInsulated: true });
  assert.equal(result.ok, true);
  assert.equal(result.bestRider.id, "aarav");
  assert.match(
    result.matches.find((rider) => rider.id === "meera").blockers.join(" "),
    /Can carry 20 meals/,
  );
  assert.match(
    result.matches.find((rider) => rider.id === "rohan").blockers.join(" "),
    /No insulated box/,
  );
});

test("16 riders site: invalid meals and unavailable riders are refused", () => {
  const invalid = evaluateRiders(ROSTER, { meals: 0, pickupArea: "Indiranagar" });
  assert.equal(invalid.ok, false);
  assert.match(invalid.reason, /positive whole number/);

  const unavailable = evaluateRiders(
    ROSTER.map((rider) => ({ ...rider, available: rider.id !== "aarav" })),
    { meals: 40, pickupArea: "Indiranagar", needsInsulated: true },
  );
  assert.equal(unavailable.ok, false);
  assert.equal(unavailable.bestRider, null);
  assert.match(
    unavailable.matches.find((rider) => rider.id === "aarav").blockers.join(" "),
    /Already assigned/,
  );
});

// --- App.page flows (stateful; run last, in order) ---

const SECRET_ADDRESS = "Demo Kitchen, 100 Feet Road (demo address)";
const SECRET_PHONE = "+91 90000 00000";

test("17 privacy: getState never returns exact address or phone", () => {
  const now = Date.now();
  const created = MainApp.page.createListing({
    dish: "Dal tadka, jeera rice & seasonal sabzi",
    meals: 40,
    dietary: "veg",
    allergens: ["milk", "wheat"],
    cookedAt: new Date(now - 45 * 60000).toISOString(),
    safeUntil: new Date(now + 105 * 60000).toISOString(),
    pickupArea: "Indiranagar, Bengaluru",
    exactAddress: SECRET_ADDRESS,
    phone: SECRET_PHONE,
    sealed: true,
    temperature: "hot",
  });
  assert.equal(created.ok, true);

  const state = MainApp.page.getState();
  const serialised = JSON.stringify(state);
  assert.equal(serialised.includes(SECRET_ADDRESS), false);
  assert.equal(serialised.includes(SECRET_PHONE), false);
  assert.equal(state.listing.hasExactAddress, true);
  assert.equal(state.listing.hasPhone, true);
  assert.equal(state.listing.privateDetailsShared, false);
  assert.equal(state.status, "listed");
});

test("18 dispatch flow: planRescue matches Seva Kitchen + Aarav, checkDispatch ok", () => {
  const planned = MainApp.page.planRescue();
  assert.equal(planned.ok, true);
  assert.equal(planned.plan.destination, "Seva Kitchen");
  assert.equal(planned.plan.rider, "Aarav");
  assert.equal(planned.plan.meals, 40);

  const check = MainApp.page.checkDispatch();
  assert.equal(check.ok, true);
  assert.equal(check.summary.destination, "Seva Kitchen");
});

test("19 dispatch flow: confirmDispatch succeeds once, second dispatch refused", () => {
  const dispatched = MainApp.page.confirmDispatch();
  assert.equal(dispatched.ok, true);
  assert.match(dispatched.dispatch.pickupCode, /^RM-/);
  assert.equal(dispatched.dispatch.destination, "Seva Kitchen");

  const again = MainApp.page.confirmDispatch();
  assert.equal(again.ok, false);
  assert.match(again.reason, /already been dispatched/);

  // Even after dispatch, getState itself still withholds address/phone.
  const serialised = JSON.stringify(MainApp.page.getState());
  assert.equal(serialised.includes(SECRET_ADDRESS), false);
  assert.equal(serialised.includes(SECRET_PHONE), false);
});

test("20 seva site: reservation decrements available capacity, overflow refused", () => {
  const before = SevaApp.page.getState();
  assert.equal(before.availableMeals, 60);

  const arrivalAt = new Date(Date.now() + 45 * 60000).toISOString();
  const reserved = SevaApp.page.reserveCapacity({
    name: "Demo Restaurant",
    meals: 10,
    dietary: "veg",
    arrivalAt,
  });
  assert.equal(reserved.ok, true);
  assert.match(reserved.reservation.code, /^SK-/);
  assert.equal(reserved.availableMeals, 50);
  assert.equal(SevaApp.page.getState().availableMeals, 50);

  const overflow = SevaApp.page.reserveCapacity({
    name: "Demo Restaurant",
    meals: 80,
    dietary: "veg",
    arrivalAt,
  });
  assert.equal(overflow.ok, false);
  assert.equal(SevaApp.page.getState().availableMeals, 50);
});

test("21 riders site: assignment marks rider unavailable, re-assignment refused", () => {
  const assigned = RidersApp.page.assignRider({
    riderId: "aarav",
    meals: 40,
    pickupArea: "Indiranagar, Bengaluru",
    needsInsulated: true,
  });
  assert.equal(assigned.ok, true);
  assert.match(assigned.assignment.code, /^SS-/);

  const state = RidersApp.page.getState();
  assert.equal(state.riders.find((rider) => rider.id === "aarav").available, false);

  const again = RidersApp.page.assignRider({
    riderId: "aarav",
    meals: 40,
    pickupArea: "Indiranagar, Bengaluru",
    needsInsulated: true,
  });
  assert.equal(again.ok, false);
  assert.match(again.reason, /cannot take this pickup/);

  // Rohan still cannot take insulated food.
  const uninsulated = RidersApp.page.assignRider({
    riderId: "rohan",
    meals: 40,
    pickupArea: "Indiranagar, Bengaluru",
    needsInsulated: true,
  });
  assert.equal(uninsulated.ok, false);
  assert.match(uninsulated.reason, /No insulated box/);
});
