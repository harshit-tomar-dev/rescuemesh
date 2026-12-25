// RescueMesh (main site) — plain pre-agentification prototype.
// The page UI and the future agent runtime share the exact same methods:
// App.page.getState / createListing / planRescue / checkDispatch / confirmDispatch.
// Safety and matching are deterministic JavaScript. An LLM may explain these
// results later; it must never invent or overrule them.

export const DEMO_NGOS = [
  {
    id: "seva-kitchen",
    name: "Seva Kitchen",
    kind: "Community kitchen · partner site",
    capacityAvailable: 60,
    accepts: ["veg", "non-veg"],
    distanceKm: 2.4,
    closesInMinutes: 240,
    storage: "Hot-holding + cold storage",
    demo: true,
  },
  {
    id: "hope-tiffin-trust",
    name: "Hope Tiffin Trust",
    kind: "Community kitchen · demo listing",
    capacityAvailable: 25,
    accepts: ["veg"],
    distanceKm: 1.6,
    closesInMinutes: 180,
    storage: "Hot-holding",
    demo: true,
  },
  {
    id: "annapurna-hall",
    name: "Annapurna Hall",
    kind: "Community hall kitchen · demo listing",
    capacityAvailable: 80,
    accepts: ["non-veg"],
    distanceKm: 6.8,
    closesInMinutes: 90,
    storage: "Cold storage",
    demo: true,
  },
];

export const DEMO_RIDERS = [
  {
    id: "aarav",
    name: "Aarav",
    provider: "SwiftSeva Riders · partner site",
    vehicle: "Motorbike",
    capacityMeals: 50,
    insulatedBox: true,
    etaMinutes: 18,
    demo: true,
  },
  {
    id: "meera",
    name: "Meera",
    provider: "SwiftSeva Riders · partner site",
    vehicle: "Bicycle",
    capacityMeals: 20,
    insulatedBox: true,
    etaMinutes: 12,
    demo: true,
  },
  {
    id: "rohan",
    name: "Rohan",
    provider: "SwiftSeva Riders · partner site",
    vehicle: "Auto-rickshaw",
    capacityMeals: 80,
    insulatedBox: false,
    etaMinutes: 28,
    demo: true,
  },
];

const ALLERGEN_LABELS = {
  none: "None of the common allergens",
  milk: "Milk",
  egg: "Egg",
  peanut: "Peanut",
  "tree-nuts": "Tree nuts",
  soy: "Soy",
  wheat: "Wheat / gluten",
  fish: "Fish",
  shellfish: "Shellfish",
  sesame: "Sesame",
  unknown: "Unknown",
};

function toDate(value) {
  if (value instanceof Date) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatTime(date) {
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Deterministic safety gate. Returns every failing reason, never a guess.
 * Pure function: same input + same `now` always gives the same result.
 */
export function evaluateSafety(listing, now = new Date()) {
  const reasons = [];
  const checks = {
    notExpired: true,
    allergensDeclared: true,
    sealed: true,
    safeTemperature: true,
  };
  const safeUntil = toDate(listing?.safeUntil);
  const cookedAt = toDate(listing?.cookedAt);

  if (!safeUntil || safeUntil.getTime() <= now.getTime()) {
    checks.notExpired = false;
    reasons.push(
      safeUntil
        ? `Expired: the safe-until time (${formatTime(safeUntil)}) has already passed.`
        : "Expired: no valid safe-until time was given.",
    );
  }
  if (cookedAt && safeUntil && safeUntil.getTime() <= cookedAt.getTime()) {
    checks.notExpired = false;
    reasons.push("Safe-until time must be after the cooked time.");
  }
  if (cookedAt && cookedAt.getTime() > now.getTime()) {
    checks.notExpired = false;
    reasons.push("Cooked time is in the future.");
  }

  const allergens = Array.isArray(listing?.allergens) ? listing.allergens : [];
  if (allergens.length === 0) {
    checks.allergensDeclared = false;
    reasons.push("Allergens not declared: tick what is in the dish, or “None of these”.");
  } else if (allergens.includes("unknown")) {
    checks.allergensDeclared = false;
    reasons.push("Unknown allergens: food with undeclared allergens cannot be dispatched.");
  }

  if (listing?.sealed !== true) {
    checks.sealed = false;
    reasons.push("Packaging is not sealed: only closed, food-safe containers can travel.");
  }

  if (listing?.temperature === "room") {
    checks.safeTemperature = false;
    reasons.push("Unsafe holding temperature: food held at room temperature cannot be dispatched.");
  } else if (listing?.temperature !== "hot" && listing?.temperature !== "chilled") {
    checks.safeTemperature = false;
    reasons.push("Unsafe holding temperature: food must be hot-held (60°C+) or chilled (5°C or below).");
  }

  return { ok: reasons.length === 0, reasons, checks };
}

function travelMinutes(distanceKm) {
  return Math.max(6, Math.round(distanceKm * 5));
}

/** Explainable NGO scoring. Ineligible kitchens keep their exact reasons. */
export function scoreNgos(listing, ngos = DEMO_NGOS, now = new Date(), riderEtaMinutes = 18) {
  const safeUntil = toDate(listing.safeUntil);
  return ngos
    .map((ngo) => {
      const reasons = [];
      const blockers = [];
      let score = 0;

      if (ngo.capacityAvailable >= listing.meals) {
        const fit = 1 - (ngo.capacityAvailable - listing.meals) / Math.max(ngo.capacityAvailable, 1);
        score += 25 + Math.round(10 * fit);
        reasons.push({ ok: true, text: `Capacity: room for ${ngo.capacityAvailable} meals, you have ${listing.meals}.` });
      } else {
        blockers.push(`Only room for ${ngo.capacityAvailable} meals; this listing has ${listing.meals}.`);
        reasons.push({ ok: false, text: `Capacity: only ${ngo.capacityAvailable} meals of room for ${listing.meals} meals.` });
      }

      if (ngo.accepts.includes(listing.dietary)) {
        score += 20;
        reasons.push({ ok: true, text: `Dietary fit: accepts ${listing.dietary === "veg" ? "vegetarian" : "non-vegetarian"} food tonight.` });
      } else {
        blockers.push(`Does not accept ${listing.dietary} food tonight.`);
        reasons.push({ ok: false, text: `Dietary fit: not accepting ${listing.dietary} food tonight.` });
      }

      const distanceScore = Math.max(0, Math.round(20 - ngo.distanceKm * 2.2));
      score += distanceScore;
      reasons.push({ ok: ngo.distanceKm <= 4, text: `Distance: ${ngo.distanceKm} km from the pickup area.` });

      const arrival = new Date(now.getTime() + (riderEtaMinutes + travelMinutes(ngo.distanceKm)) * 60000);
      const closesAt = new Date(now.getTime() + ngo.closesInMinutes * 60000);
      const expiryMargin = safeUntil ? Math.round((safeUntil - arrival) / 60000) : -1;
      if (arrival > closesAt) {
        blockers.push(`Would arrive at ${formatTime(arrival)}, after this kitchen closes at ${formatTime(closesAt)}.`);
        reasons.push({ ok: false, text: `Closing: arrival ${formatTime(arrival)} is after closing ${formatTime(closesAt)}.` });
      } else if (expiryMargin < 0) {
        blockers.push("Food would pass its safe-until time before arrival.");
        reasons.push({ ok: false, text: "Expiry: food would be past its safe window on arrival." });
      } else {
        score += Math.min(25, 10 + Math.round(expiryMargin / 6));
        reasons.push({ ok: true, text: `Timing: arrives ~${formatTime(arrival)}, ${expiryMargin} min inside the safe window, before ${formatTime(closesAt)} closing.` });
      }

      return {
        ...ngo,
        score: blockers.length ? Math.min(score, 45) : Math.min(score, 100),
        eligible: blockers.length === 0,
        blockers,
        reasons,
        arrivalAt: arrival.toISOString(),
        closesAt: closesAt.toISOString(),
        expiryMarginMinutes: expiryMargin,
      };
    })
    .sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.score - a.score);
}

/** Explainable rider scoring. Capacity and insulation are hard requirements. */
export function scoreRiders(listing, riders = DEMO_RIDERS) {
  const needsInsulation = listing.temperature === "hot" || listing.temperature === "chilled";
  return riders
    .map((rider) => {
      const reasons = [];
      const blockers = [];
      let score = 0;

      if (rider.capacityMeals >= listing.meals) {
        score += 35;
        reasons.push({ ok: true, text: `Capacity: can carry ${rider.capacityMeals} meals; this listing has ${listing.meals}.` });
      } else {
        blockers.push(`Can carry ${rider.capacityMeals} meals; this listing has ${listing.meals}.`);
        reasons.push({ ok: false, text: `Capacity: can carry ${rider.capacityMeals} meals, listing has ${listing.meals}.` });
      }

      if (!needsInsulation || rider.insulatedBox) {
        score += 25;
        reasons.push({ ok: true, text: rider.insulatedBox ? "Insulated box: yes, temperature stays safe in transit." : "Insulated box: not required for this listing." });
      } else {
        blockers.push("No insulated box for temperature-sensitive food.");
        reasons.push({ ok: false, text: "Insulated box: none — unsafe for this food." });
      }

      score += Math.max(0, Math.round(25 - rider.etaMinutes * 0.6));
      reasons.push({ ok: rider.etaMinutes <= 20, text: `ETA to pickup: ${rider.etaMinutes} minutes.` });

      score += rider.vehicle === "Motorbike" ? 15 : rider.vehicle === "Auto-rickshaw" ? 11 : 7;
      reasons.push({ ok: true, text: `Vehicle: ${rider.vehicle}.` });

      return {
        ...rider,
        score: blockers.length ? Math.min(score, 45) : Math.min(score, 100),
        eligible: blockers.length === 0,
        blockers,
        reasons,
      };
    })
    .sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.score - a.score);
}

const state = {
  status: "idle", // idle | refused | listed | planned | dispatched
  listing: null, // includes private fields; never returned whole
  safety: null,
  plan: null,
  dispatch: null,
};

function publicListing(listing) {
  if (!listing) return null;
  const { exactAddress, phone, ...rest } = listing;
  return {
    ...rest,
    allergenLabels: listing.allergens.map((a) => ALLERGEN_LABELS[a] ?? a),
    hasExactAddress: Boolean(exactAddress),
    hasPhone: Boolean(phone),
    privateDetailsShared: state.status === "dispatched",
  };
}

function publicPlan(plan) {
  if (!plan) return null;
  return {
    destination: plan.ngo.name,
    destinationId: plan.ngo.id,
    rider: plan.rider.name,
    riderId: plan.rider.id,
    meals: state.listing.meals,
    pickupArea: state.listing.pickupArea,
    pickupWindow: plan.pickupWindow,
    arrivalAt: plan.ngo.arrivalAt,
    expiryMarginMinutes: plan.ngo.expiryMarginMinutes,
    ngoScore: plan.ngo.score,
    riderScore: plan.rider.score,
  };
}

function normalizeListing(input = {}) {
  const allergens = Array.isArray(input.allergens) ? [...new Set(input.allergens)] : [];
  return {
    dish: String(input.dish ?? "").trim(),
    meals: Number.parseInt(input.meals, 10),
    dietary: input.dietary === "non-veg" ? "non-veg" : "veg",
    allergens: allergens.includes("none") && allergens.length > 1
      ? allergens.filter((a) => a !== "none")
      : allergens,
    cookedAt: toDate(input.cookedAt)?.toISOString() ?? null,
    safeUntil: toDate(input.safeUntil)?.toISOString() ?? null,
    pickupArea: String(input.pickupArea ?? "").trim(),
    exactAddress: String(input.exactAddress ?? "").trim(),
    phone: String(input.phone ?? "").trim(),
    sealed: input.sealed === true,
    temperature: ["hot", "chilled", "room", "unknown"].includes(input.temperature)
      ? input.temperature
      : "unknown",
  };
}

function validateListing(listing) {
  const problems = [];
  if (!listing.dish) problems.push("Dish is required.");
  if (!Number.isInteger(listing.meals) || listing.meals < 1 || listing.meals > 500) {
    problems.push("Meals must be a whole number between 1 and 500.");
  }
  if (!listing.cookedAt) problems.push("Cooked time is required.");
  if (!listing.safeUntil) problems.push("Safe-until time is required.");
  if (!listing.pickupArea) problems.push("Pickup area is required.");
  if (!listing.exactAddress) problems.push("Exact pickup address is required (it stays private until dispatch).");
  if (!listing.phone) problems.push("Pickup phone is required (it stays private until dispatch).");
  return problems;
}

export const App = {
  page: {
    /** Public state only. Exact address and phone are never included. */
    getState() {
      return {
        site: "RescueMesh",
        demoData: true,
        status: state.status,
        listing: publicListing(state.listing),
        safety: state.safety,
        plan: publicPlan(state.plan),
        dispatch: state.dispatch
          ? {
              status: "dispatched",
              pickupCode: state.dispatch.pickupCode,
              destination: state.dispatch.destination,
              rider: state.dispatch.rider,
              dispatchedAt: state.dispatch.dispatchedAt,
            }
          : null,
        partners: DEMO_NGOS.map((n) => n.name),
        riderProvider: "SwiftSeva Riders",
      };
    },

    createListing(input) {
      const listing = normalizeListing(input);
      const problems = validateListing(listing);
      if (problems.length) {
        return { ok: false, reason: problems.join(" "), reasons: problems };
      }
      state.listing = listing;
      state.plan = null;
      state.dispatch = null;
      state.safety = evaluateSafety(listing);
      state.status = state.safety.ok ? "listed" : "refused";
      renderAll();
      if (!state.safety.ok) {
        return {
          ok: false,
          reason: `Safety gate refused this listing. ${state.safety.reasons.join(" ")}`,
          reasons: state.safety.reasons,
          safety: state.safety,
          listing: publicListing(listing),
        };
      }
      return { ok: true, listing: publicListing(listing), safety: state.safety };
    },

    planRescue() {
      if (!state.listing) return { ok: false, reason: "No listing yet. Create a surplus listing first." };
      state.safety = evaluateSafety(state.listing);
      if (!state.safety.ok) {
        state.status = "refused";
        state.plan = null;
        renderAll();
        return {
          ok: false,
          reason: `Safety gate refused this listing. ${state.safety.reasons.join(" ")}`,
          reasons: state.safety.reasons,
        };
      }
      const riders = scoreRiders(state.listing);
      const bestRider = riders.find((r) => r.eligible);
      const ngos = scoreNgos(state.listing, DEMO_NGOS, new Date(), bestRider?.etaMinutes ?? 18);
      const bestNgo = ngos.find((n) => n.eligible);
      if (!bestNgo || !bestRider) {
        state.plan = null;
        state.status = "listed";
        renderAll({ ngos, riders });
        const why = [
          !bestNgo ? "no community kitchen can take this listing tonight" : null,
          !bestRider ? "no rider can carry this listing safely" : null,
        ].filter(Boolean).join(" and ");
        return { ok: false, reason: `No safe match: ${why}. See the match board for exact reasons.`, ngos, riders };
      }
      const now = Date.now();
      const pickupStart = new Date(now + bestRider.etaMinutes * 60000);
      const pickupEnd = new Date(pickupStart.getTime() + 15 * 60000);
      state.plan = {
        ngo: bestNgo,
        rider: bestRider,
        ngos,
        riders,
        pickupWindow: `${formatTime(pickupStart)}–${formatTime(pickupEnd)}`,
      };
      state.status = "planned";
      renderAll();
      return { ok: true, plan: publicPlan(state.plan), ngos, riders };
    },

    /** Summary for the confirmation dialog. Refuses if dispatch is not safe/ready. */
    checkDispatch() {
      if (state.status === "dispatched") return { ok: false, reason: "This rescue has already been dispatched." };
      if (!state.listing) return { ok: false, reason: "No listing yet. Create a surplus listing first." };
      state.safety = evaluateSafety(state.listing);
      if (!state.safety.ok) {
        state.status = "refused";
        state.plan = null;
        renderAll();
        return {
          ok: false,
          reason: `Dispatch refused by the safety gate. ${state.safety.reasons.join(" ")}`,
          reasons: state.safety.reasons,
        };
      }
      if (!state.plan) return { ok: false, reason: "No match planned yet. Find the best match before dispatching." };
      return { ok: true, summary: publicPlan(state.plan), listing: publicListing(state.listing) };
    },

    /** Irreversible. The UI must show a confirmation dialog before calling this. */
    confirmDispatch() {
      const check = App.page.checkDispatch();
      if (!check.ok) return check;
      const code = `RM-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      state.dispatch = {
        pickupCode: code,
        destination: state.plan.ngo.name,
        rider: state.plan.rider.name,
        dispatchedAt: new Date().toISOString(),
      };
      state.status = "dispatched";
      renderAll();
      return { ok: true, dispatch: { ...state.dispatch }, plan: publicPlan(state.plan) };
    },
  },
};

// ---------- Browser UI (skipped when imported by Node tests) ----------

const inBrowser = typeof document !== "undefined";
const $ = (id) => (inBrowser ? document.getElementById(id) : null);

function setStatus(message) {
  const el = $("form-status");
  if (el) el.textContent = message;
}

function renderSafety() {
  const chip = $("safety-chip");
  if (!chip) return;
  const list = $("safety-list");
  const result = $("safety-result");
  const countdown = $("countdown");
  const labels = [
    ["notExpired", "Not past its safe-until time"],
    ["allergensDeclared", "Allergens declared"],
    ["sealed", "Packaging sealed"],
    ["safeTemperature", "Held at a safe temperature"],
  ];
  if (!state.listing || !state.safety) {
    chip.textContent = "Waiting for a listing";
    chip.className = "status-chip";
    countdown.hidden = true;
    return;
  }
  countdown.hidden = false;
  list.innerHTML = labels
    .map(([key, label]) => {
      const pass = state.safety.checks[key];
      return `<li class="safety-item ${pass ? "is-pass" : "is-fail"}"><span aria-hidden="true">${pass ? "✓" : "✕"}</span> ${label}</li>`;
    })
    .join("");
  if (state.safety.ok) {
    chip.textContent = "Safety gate passed";
    chip.className = "status-chip status-open";
    result.className = "safety-result is-pass";
    result.innerHTML = `<p><strong>Safe to rescue.</strong> ${escapeHtml(state.listing.meals)} ${state.listing.dietary} meals of ${escapeHtml(state.listing.dish)} can be matched now.</p>`;
  } else {
    chip.textContent = "Refused by safety gate";
    chip.className = "status-chip status-bad";
    result.className = "safety-result is-fail";
    result.innerHTML = `<p><strong>Dispatch refused.</strong> No match or dispatch is possible until this is fixed:</p><ul>${state.safety.reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}</ul>`;
  }
  updateCountdown();
}

function updateCountdown() {
  const box = $("countdown");
  if (!box || !state.listing) return;
  const safeUntil = toDate(state.listing.safeUntil);
  const remaining = safeUntil - Date.now();
  const value = $("countdown-value");
  const sub = $("countdown-sub");
  if (remaining <= 0) {
    box.classList.add("is-expired");
    value.textContent = "Expired";
    sub.textContent = `Safe window ended at ${formatTime(safeUntil)}. Dispatch is refused.`;
    if (state.status === "listed" || state.status === "planned") {
      state.safety = evaluateSafety(state.listing);
      state.status = "refused";
      state.plan = null;
      renderAll();
    }
    return;
  }
  box.classList.remove("is-expired");
  const totalSeconds = Math.floor(remaining / 1000);
  const h = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
  const m = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
  const s = String(totalSeconds % 60).padStart(2, "0");
  value.textContent = `${h}:${m}:${s}`;
  sub.textContent = `Safe until ${formatTime(safeUntil)} · pickup area ${state.listing.pickupArea}`;
}

function matchCard(item, meta, isBest) {
  return `
    <article class="match-card ${isBest ? "is-best" : ""} ${item.eligible ? "" : "is-ineligible"}">
      <div class="match-card-head">
        <strong>${escapeHtml(item.name)}</strong>
        ${isBest ? '<span class="best-badge">Best match</span>' : ""}
        ${item.eligible ? "" : '<span class="status-chip status-bad">Cannot take this</span>'}
      </div>
      <p class="match-meta">${escapeHtml(meta)}</p>
      <div class="score-row">
        <div class="score-track" role="img" aria-label="Match score ${item.score} out of 100"><div class="score-fill" style="width:${item.score}%"></div></div>
        <span class="score-value">${item.score}/100</span>
      </div>
      <ul class="reason-list">
        ${item.reasons.map((r) => `<li class="${r.ok ? "reason-ok" : "reason-bad"}"><span aria-hidden="true">${r.ok ? "✓" : "✕"}</span><span>${escapeHtml(r.text)}</span></li>`).join("")}
      </ul>
    </article>`;
}

function renderBoards(boards) {
  const ngoBoard = $("ngo-board");
  if (!ngoBoard) return;
  const riderBoard = $("rider-board");
  const ngos = boards?.ngos ?? state.plan?.ngos;
  const riders = boards?.riders ?? state.plan?.riders;
  if (!ngos || !riders) {
    ngoBoard.innerHTML = `<p class="board-empty">${state.status === "refused" ? "The safety gate refused this listing, so no kitchens were matched." : "Create a safe listing, then choose “Find best match”."}</p>`;
    riderBoard.innerHTML = `<p class="board-empty">${state.status === "refused" ? "No rider is dispatched for refused food." : "Riders from SwiftSeva Riders will be scored here."}</p>`;
    return;
  }
  ngoBoard.innerHTML = ngos
    .map((ngo, i) => matchCard(ngo, `${ngo.kind} · ${ngo.distanceKm} km · room for ${ngo.capacityAvailable} meals · ${ngo.storage}`, i === 0 && ngo.eligible))
    .join("");
  riderBoard.innerHTML = riders
    .map((rider, i) => matchCard(rider, `${rider.provider} · ${rider.vehicle} · carries ${rider.capacityMeals} meals · ${rider.insulatedBox ? "insulated box" : "no insulated box"}`, i === 0 && rider.eligible))
    .join("");
}

function renderRouteAndTimeline() {
  const chip = $("route-chip");
  if (!chip) return;
  const summary = $("route-summary");
  const dispatchButton = $("dispatch-button");
  const planButton = $("plan-button");
  const riderMarker = $("route-rider");
  const timelineChip = $("timeline-chip");
  const items = [...document.querySelectorAll(".timeline-item")];
  const pickupCode = $("pickup-code");
  const reveal = $("rider-reveal");
  const revealText = $("rider-reveal-text");

  planButton.disabled = !(state.status === "listed" || state.status === "planned");
  dispatchButton.disabled = state.status !== "planned";
  dispatchButton.textContent = state.status === "dispatched" ? "Rescue dispatched ✓" : "Review & dispatch rescue";

  const doneCount = { idle: 0, refused: 1, listed: 1, planned: 2, dispatched: 4 }[state.status] ?? 0;
  items.forEach((item, i) => {
    item.classList.toggle("is-done", i < doneCount);
    item.classList.toggle("is-current", i === doneCount && state.status !== "dispatched");
  });
  timelineChip.textContent = {
    idle: "Not started",
    refused: "Refused at safety gate",
    listed: "Listing posted",
    planned: "Matched — awaiting your confirmation",
    dispatched: "Dispatched",
  }[state.status];

  if (state.plan) {
    const plan = publicPlan(state.plan);
    chip.textContent = state.status === "dispatched" ? "Rider dispatched" : "Route planned";
    chip.className = "status-chip status-open";
    $("route-from").textContent = state.listing.pickupArea;
    $("route-to").textContent = plan.destination;
    riderMarker.hidden = false;
    summary.innerHTML = `<p><strong>${escapeHtml(plan.rider)}</strong> (${escapeHtml(state.plan.rider.vehicle)}, insulated box) picks up <strong>${plan.meals} meals</strong> in ${escapeHtml(plan.pickupArea)} between <strong>${escapeHtml(plan.pickupWindow)}</strong>, arriving at <strong>${escapeHtml(plan.destination)}</strong> around <strong>${formatTime(new Date(plan.arrivalAt))}</strong> — ${plan.expiryMarginMinutes} minutes inside the safe window.</p>`;
  } else {
    chip.textContent = state.status === "refused" ? "No route — refused" : "No route yet";
    chip.className = state.status === "refused" ? "status-chip status-bad" : "status-chip";
    riderMarker.hidden = true;
    summary.innerHTML = `<p>${state.status === "refused" ? "The safety gate refused this listing, so no route was planned and no rider was contacted." : "When a match is found, the route, rider ETA and arrival margin will appear here."}</p>`;
  }

  if (state.status === "dispatched" && state.dispatch) {
    pickupCode.hidden = false;
    $("pickup-code-value").textContent = state.dispatch.pickupCode;
    reveal.classList.add("is-revealed");
    revealText.innerHTML = `<strong>${escapeHtml(state.dispatch.rider)}</strong> can now see: ${escapeHtml(state.listing.exactAddress)} · ${escapeHtml(state.listing.phone)}. Partner sites never received these details.`;
  } else {
    pickupCode.hidden = true;
    reveal.classList.remove("is-revealed");
    revealText.textContent = "Pickup area only. Your exact address and phone stay hidden until you confirm dispatch.";
  }
}

function renderAll(boards) {
  if (!inBrowser) return;
  renderSafety();
  renderBoards(boards);
  renderRouteAndTimeline();
}

function readForm() {
  const form = $("listing-form");
  const data = new FormData(form);
  return {
    dish: data.get("dish"),
    meals: data.get("meals"),
    dietary: data.get("dietary"),
    allergens: data.getAll("allergens"),
    cookedAt: data.get("cookedAt"),
    safeUntil: data.get("safeUntil"),
    pickupArea: data.get("pickupArea"),
    exactAddress: data.get("exactAddress"),
    phone: data.get("phone"),
    sealed: data.get("sealed") === "on",
    temperature: data.get("temperature"),
  };
}

function toLocalInputValue(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fillPreset(kind) {
  const now = Date.now();
  const form = $("listing-form");
  const set = (id, value) => { $(id).value = value; };
  form.querySelectorAll('input[name="allergens"]').forEach((box) => { box.checked = false; });
  if (kind === "expired") {
    set("dish", "Vegetable biryani & raita");
    set("meals", "25");
    set("dietary", "veg");
    set("cooked-at", toLocalInputValue(new Date(now - 5 * 60 * 60000)));
    set("safe-until", toLocalInputValue(new Date(now - 35 * 60000)));
    set("pickup-area", "Koramangala, Bengaluru");
    set("temperature", "hot");
    form.querySelector('input[name="allergens"][value="milk"]').checked = true;
    $("sealed").checked = true;
  } else {
    set("dish", "Dal tadka, jeera rice & seasonal sabzi");
    set("meals", "40");
    set("dietary", "veg");
    set("cooked-at", toLocalInputValue(new Date(now - 45 * 60000)));
    set("safe-until", toLocalInputValue(new Date(now + 105 * 60000)));
    set("pickup-area", "Indiranagar, Bengaluru");
    set("temperature", "hot");
    form.querySelector('input[name="allergens"][value="milk"]').checked = true;
    form.querySelector('input[name="allergens"][value="wheat"]').checked = true;
    $("sealed").checked = true;
  }
  set("exact-address", "Demo Kitchen, 100 Feet Road (demo address)");
  set("phone", "+91 90000 00000");
}

function submitListing({ thenPlan = false } = {}) {
  const result = App.page.createListing(readForm());
  if (!result.ok) {
    setStatus(result.reason);
    document.getElementById("rescue")?.scrollIntoView({ behavior: "smooth", block: "start" });
    return result;
  }
  setStatus("Safety gate passed. Now find the best kitchen and rider.");
  if (thenPlan) planFromUi();
  return result;
}

function planFromUi() {
  const result = App.page.planRescue();
  setStatus(result.ok
    ? `Best match: ${result.plan.destination} with rider ${result.plan.rider}. Review the route, then dispatch.`
    : result.reason);
  if (result.ok) document.getElementById("match-board")?.scrollIntoView({ behavior: "smooth", block: "start" });
  return result;
}

function openConfirmDialog() {
  const check = App.page.checkDispatch();
  if (!check.ok) {
    setStatus(check.reason);
    return;
  }
  const s = check.summary;
  $("confirm-details").innerHTML = `
    <dt>Meals</dt><dd>${s.meals} ${escapeHtml(state.listing.dietary)} meals — ${escapeHtml(state.listing.dish)}</dd>
    <dt>Destination</dt><dd>${escapeHtml(s.destination)} (demo partner)</dd>
    <dt>Rider</dt><dd>${escapeHtml(s.rider)} · SwiftSeva Riders (demo)</dd>
    <dt>Pickup window</dt><dd>${escapeHtml(s.pickupWindow)} · ${escapeHtml(s.pickupArea)}</dd>
    <dt>Arrival</dt><dd>~${formatTime(new Date(s.arrivalAt))}, ${s.expiryMarginMinutes} min inside the safe window</dd>`;
  $("confirm-dialog").showModal();
}

function initUi() {
  if (!inBrowser) return;
  window.App = App;
  $("listing-form").addEventListener("submit", (event) => {
    event.preventDefault();
    submitListing();
  });
  $("plan-button").addEventListener("click", planFromUi);
  $("dispatch-button").addEventListener("click", openConfirmDialog);
  $("confirm-dispatch-button").addEventListener("click", (event) => {
    event.preventDefault();
    const result = App.page.confirmDispatch();
    $("confirm-dialog").close();
    setStatus(result.ok
      ? `Dispatched. Pickup code ${result.dispatch.pickupCode}. ${result.dispatch.rider} now has the exact address.`
      : result.reason);
  });
  $("preset-demo").addEventListener("click", () => {
    fillPreset("demo");
    submitListing({ thenPlan: true });
  });
  $("preset-expired").addEventListener("click", () => {
    fillPreset("expired");
    submitListing();
  });
  renderAll();
  window.setInterval(updateCountdown, 1000);
}

initUi();
