// RescueMesh shared deterministic core.
//
// Pure functions only: no DOM, no network, no storage, no ambient clock
// reads except through the injected `now` argument (which defaults to the
// current time for page convenience; tests always inject it). Inputs are
// cloned and never mutated. An LLM may orchestrate and explain these
// results; it must never invent or overrule them.
//
// Safety semantics (IMPLEMENTATION_PLAN.md section F.3):
// - collectionDeadline is the latest pickup time the donor/operation sets.
// - verifiedSafeUseDeadline is the time until which safety is verified on
//   a stated basis (preparation time + storage/temperature + packaging).
// They are separate fields, separately checked. Safety is never inferred
// from a countdown alone: unknown allergens, unsealed packaging, unsafe or
// unknown holding temperature, or missing preparation/verification data
// all block allocation with exact reasons.

import { NGO_ALPHA, NGO_BETA, VOLUNTEERS } from "./demo-data.js";

/** Allergen enum. "unknown" is a declaration state, never an ingredient. */
export const ALLERGENS = [
  "unknown",
  "milk",
  "wheat",
  "peanut",
  "sesame",
  "egg",
  "soy",
  "tree-nuts",
  "fish",
  "shellfish",
  "mustard",
  "celery",
  "gluten",
];

const OFFER_TTL_MINUTES = 30;
const KNOWN_NGO_PROFILES = [NGO_ALPHA, NGO_BETA];

// ---------- small pure helpers ----------

function clone(value) {
  if (value === null || typeof value !== "object") return value;
  if (typeof structuredClone === "function") return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function toDate(value) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : new Date(value.getTime());
  }
  if (value === null || value === undefined || value === "") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function resolveNow(now) {
  return toDate(now) ?? new Date();
}

function addMinutes(date, minutes) {
  return new Date(date.getTime() + minutes * 60000);
}

/** Human time for display, e.g. "9:00 pm". Machine times stay ISO. */
export function formatTime(iso) {
  const date = toDate(iso);
  if (!date) return "unknown time";
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

let idCounter = 0;

/**
 * Unique id within this page/process, e.g. makeId("offer") -> "offer-0001".
 * Deterministic per process run (a counter, not randomness), so tests and
 * audit trails are reproducible. Offer ids below are instead derived from
 * the offer contents, so re-evaluating the identical request at the same
 * `now` yields the identical offer id (idempotent transcription).
 */
export function makeId(prefix = "id") {
  const clean = String(prefix).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "id";
  idCounter += 1;
  return `${clean}-${String(idCounter).padStart(4, "0")}`;
}

function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(",")}}`;
}

function contentId(prefix, seed) {
  const text = stableStringify(seed);
  let hash = 0x811c9dc5; // FNV-1a
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${prefix}-${hash.toString(16).padStart(8, "0")}`;
}

/** Append-only audit event shape (plan section F.1). No private fields. */
export function auditEvent(seq, actor, type, summary, now = new Date()) {
  return {
    seq,
    at: resolveNow(now).toISOString(),
    actor: String(actor ?? "system"),
    type: String(type ?? "event"),
    summary: String(summary ?? ""),
    refs: {},
  };
}

function batchIdOf(batch) {
  return batch?.batchId ?? batch?.id ?? null;
}

function quantityOf(entry) {
  const raw = entry?.quantity ?? entry?.quantityMeals ?? entry?.servingCount;
  return typeof raw === "number" ? raw : Number(raw);
}

function dietaryOf(entry) {
  return {
    vegetarian: entry?.vegetarian ?? entry?.dietary?.vegetarian,
    vegan: entry?.vegan ?? entry?.dietary?.vegan,
  };
}

// ---------- safety gate ----------

/**
 * Deterministic safety gate for one batch. Returns every failing reason.
 * Refuses: past collection deadline, past verified safe-use deadline,
 * missing verified safe-use deadline, missing/unknown safety verification,
 * unknown or undeclared allergens, unsealed packaging, missing/unsafe
 * holding-temperature records, missing or future preparation time.
 */
export function evaluateBatchSafety(batchInput, now = new Date()) {
  const batch = clone(batchInput) ?? {};
  const at = resolveNow(now);
  const batchId = batchIdOf(batch);
  const reasons = [];
  const checks = {
    preparedAtKnown: true,
    collectionDeadlineOpen: true,
    verifiedSafeUseDeadlineKnown: true,
    verifiedSafeUseDeadlineOpen: true,
    deadlinesConsistent: true,
    safetyVerificationDeclared: true,
    allergensDeclared: true,
    allergensKnown: true,
    packagingSealed: true,
    storageTemperatureSafe: true,
  };

  const preparedAt = toDate(batch.preparedAt);
  const collectionDeadline = toDate(batch.collectionDeadline);
  const verifiedSafeUseDeadline = toDate(batch.verifiedSafeUseDeadline);

  if (!preparedAt) {
    checks.preparedAtKnown = false;
    reasons.push("Preparation time is missing: safety cannot be assessed without it.");
  } else if (preparedAt.getTime() > at.getTime()) {
    checks.preparedAtKnown = false;
    reasons.push(`Preparation time (${formatTime(preparedAt)}) is in the future.`);
  }

  if (!collectionDeadline) {
    checks.collectionDeadlineOpen = false;
    reasons.push("Collection deadline is missing: no latest pickup time was set.");
  } else if (collectionDeadline.getTime() <= at.getTime()) {
    checks.collectionDeadlineOpen = false;
    reasons.push(
      `Collection deadline (${formatTime(collectionDeadline)}) has passed: this batch can no longer be collected.`,
    );
  }

  if (!verifiedSafeUseDeadline) {
    checks.verifiedSafeUseDeadlineKnown = false;
    checks.verifiedSafeUseDeadlineOpen = false;
    reasons.push(
      "Verified safe-use deadline is missing: safety is not verified on any stated basis, and a collection countdown alone never proves food is safe.",
    );
  } else if (verifiedSafeUseDeadline.getTime() <= at.getTime()) {
    checks.verifiedSafeUseDeadlineOpen = false;
    reasons.push(
      `Verified safe-use deadline (${formatTime(verifiedSafeUseDeadline)}) has passed: this batch is outside its verified safe window.`,
    );
  }

  if (preparedAt && collectionDeadline && collectionDeadline.getTime() <= preparedAt.getTime()) {
    checks.deadlinesConsistent = false;
    reasons.push("Collection deadline must be after the preparation time.");
  }
  if (preparedAt && verifiedSafeUseDeadline && verifiedSafeUseDeadline.getTime() <= preparedAt.getTime()) {
    checks.deadlinesConsistent = false;
    reasons.push("Verified safe-use deadline must be after the preparation time.");
  }

  const verificationStatus = batch.safetyVerification?.status;
  if (verificationStatus !== "verified" && verificationStatus !== "declared") {
    checks.safetyVerificationDeclared = false;
    reasons.push(
      verificationStatus === "unknown"
        ? "Safety verification status is unknown: unverified food cannot be allocated."
        : "Safety verification is missing: the batch needs a verified or declared safety basis.",
    );
  }

  if (!Array.isArray(batch.allergens)) {
    checks.allergensDeclared = false;
    checks.allergensKnown = false;
    reasons.push("Allergen declaration is missing: declare the allergens, or an empty list for none.");
  } else if (batch.allergens.includes("unknown")) {
    checks.allergensKnown = false;
    reasons.push("Unknown allergens: food with undeclared allergens cannot be allocated.");
  } else {
    const unrecognised = batch.allergens.filter((a) => !ALLERGENS.includes(a));
    if (unrecognised.length) {
      checks.allergensKnown = false;
      reasons.push(`Unrecognised allergen declaration: ${unrecognised.join(", ")}.`);
    }
  }

  if (batch.packaging?.sealed !== true) {
    checks.packagingSealed = false;
    reasons.push("Packaging is not sealed: only closed, food-safe containers can travel.");
  }

  const required = String(batch.storage?.required ?? "").toLowerCase();
  const isHot = required === "hot-holding" || required === "hot";
  const isChilled = ["chilled", "cold-storage", "refrigerated", "cold"].includes(required);
  const isShelfStable = required === "shelf-stable";
  if (!isHot && !isChilled && !isShelfStable) {
    checks.storageTemperatureSafe = false;
    reasons.push(
      required === "room" || required === "ambient"
        ? "Unsafe holding temperature: food held at room temperature cannot be allocated."
        : "Holding temperature is unknown: food must be hot-held (60°C+), chilled (5°C or below), or declared shelf-stable.",
    );
  } else if (isHot || isChilled) {
    const records = batch.storage?.temperatureRecords;
    if (!Array.isArray(records) || records.length === 0) {
      checks.storageTemperatureSafe = false;
      reasons.push(
        `No temperature record: ${isHot ? "hot-held" : "chilled"} food needs a recorded holding temperature.`,
      );
    } else {
      for (const record of records) {
        const raw = record?.celsius;
        const celsius = typeof raw === "number" || (typeof raw === "string" && raw.trim()) ? Number(raw) : NaN;
        if (!Number.isFinite(celsius)) {
          checks.storageTemperatureSafe = false;
          reasons.push("A temperature record has no valid Celsius value.");
        } else if (isHot && celsius < 60) {
          checks.storageTemperatureSafe = false;
          reasons.push(`Unsafe holding temperature: hot-held food recorded at ${celsius}°C, below the 60°C minimum.`);
        } else if (isChilled && celsius > 5) {
          checks.storageTemperatureSafe = false;
          reasons.push(`Unsafe holding temperature: chilled food recorded at ${celsius}°C, above the 5°C maximum.`);
        }
      }
    }
  }

  const note =
    "Collection deadline is the latest pickup time set by the operation; " +
    "verified safe-use deadline is the separately verified safety limit. " +
    "Safety is never inferred from a countdown alone.";

  return {
    ok: reasons.length === 0,
    batchId,
    reasons,
    checks,
    collectionDeadline: collectionDeadline ? collectionDeadline.toISOString() : null,
    verifiedSafeUseDeadline: verifiedSafeUseDeadline ? verifiedSafeUseDeadline.toISOString() : null,
    note,
    demo: batch.demo === true,
  };
}

// ---------- NGO capacity offers ----------

function batchCompatibilityReasons(profile, entry) {
  const reasons = [];
  const name = profile.name ?? profile.id ?? "This kitchen";

  const category = entry?.category;
  if (!category) {
    reasons.push("Food category is missing, so acceptance cannot be checked.");
  } else if (
    Array.isArray(profile.acceptedCategories) &&
    profile.acceptedCategories.length > 0 &&
    !profile.acceptedCategories.includes(category)
  ) {
    reasons.push(`Category not accepted: ${name} does not accept ${category}.`);
  }

  const { vegetarian, vegan } = dietaryOf(entry);
  const acceptance = profile.dietaryAcceptance ?? {};
  if (vegan === true) {
    // Vegan food is also vegetarian; either acceptance covers it. A
    // dairy-free restriction is enforced separately via allergens.
    if (acceptance.vegan !== true && acceptance.vegetarian !== true) {
      reasons.push(`Dietary fit: ${name} does not accept vegan food.`);
    }
  } else if (vegetarian === true) {
    if (acceptance.vegetarian !== true) {
      reasons.push(`Dietary fit: ${name} does not accept vegetarian food.`);
    }
  } else if (vegetarian === false) {
    if (acceptance.nonVegetarian !== true) {
      reasons.push(`Dietary fit: ${name} does not accept non-vegetarian food.`);
    }
  } else {
    reasons.push("Dietary status is unknown, so acceptance cannot be checked.");
  }

  if (!Array.isArray(entry?.allergens)) {
    reasons.push("Allergen declaration is missing, so compatibility cannot be checked.");
  } else if (entry.allergens.includes("unknown")) {
    reasons.push("Unknown allergens: compatibility cannot be checked.");
  } else {
    const restrictions = Array.isArray(profile.allergenRestrictions) ? profile.allergenRestrictions : [];
    for (const allergen of entry.allergens) {
      if (restrictions.includes(allergen)) {
        reasons.push(`Allergen restriction: ${name} does not accept batches containing ${allergen}.`);
      }
    }
    const unrecognised = entry.allergens.filter((a) => !ALLERGENS.includes(a));
    if (unrecognised.length) {
      reasons.push(`Unrecognised allergen declaration: ${unrecognised.join(", ")}.`);
    }
  }

  return reasons;
}

/**
 * Evaluate a capacity request against one NGO profile, per batch, in the
 * order given. `ok: true` means the evaluation ran; check `lines` /
 * `acceptedQuantity` for what was actually offered (a withdrawn or
 * incompatible kitchen legitimately offers zero).
 *
 * Windows flagged `opensAfterRecoveryOnly` (or `available: false`) are
 * excluded unless the request sets `includeSecondWindow: true` (alias
 * `includeRecoveryWindows`), or names the window in `request.windowIds`.
 * That is how Alpha offers 25 initially and its second-window 15 only on a
 * Rescue Recovery re-ask. Already-reserved meals are subtracted via
 * `profile.reservedByWindow` and/or `request.reservedByWindow`
 * ({ windowId: quantity }; request values win per window).
 */
export function evaluateCapacityOffer(profileInput, requestInput, now = new Date()) {
  const profile = clone(profileInput) ?? {};
  const request = clone(requestInput) ?? {};
  const at = resolveNow(now);
  const issuedAt = at.toISOString();
  const expiresAt = addMinutes(at, OFFER_TTL_MINUTES).toISOString();
  const ngoId = profile.id ?? null;
  const ngoName = profile.name ?? ngoId ?? "Unknown kitchen";

  if (!Array.isArray(request.batches)) {
    return {
      ok: false,
      reason: "Capacity request must include a batches array.",
      offerId: null,
      ngoId,
      ngoName,
      lines: [],
      rejections: [],
      acceptedQuantity: 0,
      rejectedQuantity: 0,
      issuedAt,
      expiresAt,
      provenance: "peer-evaluated",
      demo: true,
      summary: `${ngoName}: invalid capacity request (no batches).`,
    };
  }

  const includeRecovery =
    request.includeSecondWindow === true || request.includeRecoveryWindows === true;
  const onlyWindowIds = Array.isArray(request.windowIds) ? request.windowIds : null;
  const windows = (Array.isArray(profile.windows) ? profile.windows : []).filter((window) => {
    if (onlyWindowIds) return onlyWindowIds.includes(window.id);
    if (window.opensAfterRecoveryOnly === true || window.available === false) {
      return includeRecovery;
    }
    return true;
  });
  const hasClosedRecoveryWindow = (Array.isArray(profile.windows) ? profile.windows : []).some(
    (window) =>
      (window.opensAfterRecoveryOnly === true || window.available === false) &&
      !windows.some((open) => open.id === window.id),
  );

  const reservedByWindow = {
    ...(profile.reservedByWindow ?? {}),
    ...(request.reservedByWindow ?? {}),
  };
  const remainingByWindow = new Map(
    windows.map((window) => [
      window.id,
      Math.max(0, (Number(window.capacity) || 0) - (Number(reservedByWindow[window.id]) || 0)),
    ]),
  );
  let remainingTotal = Number.isFinite(Number(profile.capacityTotal))
    ? Math.max(
        0,
        Number(profile.capacityTotal) -
          Object.values(reservedByWindow).reduce((sum, qty) => sum + (Number(qty) || 0), 0),
      )
    : Number.POSITIVE_INFINITY;

  const lines = [];
  const rejections = [];

  for (const entry of request.batches) {
    const batchId = batchIdOf(entry);
    const quantity = quantityOf(entry);

    if (!batchId || !Number.isInteger(quantity) || quantity < 1) {
      rejections.push({
        batchId: batchId ?? null,
        quantity: Number.isFinite(quantity) ? quantity : 0,
        reasons: ["Quantity must be a positive whole number of meals for a named batch."],
      });
      continue;
    }

    if (profile.withdrawn === true) {
      rejections.push({
        batchId,
        quantity,
        reasons: [`Withdrawn: ${ngoName} has withdrawn and cannot accept any batches.`],
      });
      continue;
    }

    const incompatibility = batchCompatibilityReasons(profile, entry);
    if (incompatibility.length) {
      rejections.push({ batchId, quantity, reasons: incompatibility });
      continue;
    }

    let unallocated = quantity;
    for (const window of windows) {
      if (unallocated === 0) break;
      const take = Math.min(unallocated, remainingByWindow.get(window.id) ?? 0, remainingTotal);
      if (take > 0) {
        lines.push({ batchId, quantity: take, windowId: window.id, windowLabel: window.label ?? window.id });
        remainingByWindow.set(window.id, (remainingByWindow.get(window.id) ?? 0) - take);
        remainingTotal -= take;
        unallocated -= take;
      }
    }
    if (unallocated > 0) {
      const reasons = [
        `Capacity: ${ngoName} has no remaining capacity in the available receiving window(s) for ${unallocated} meal(s) of batch ${batchId}.`,
      ];
      if (hasClosedRecoveryWindow) {
        reasons.push("A further receiving window exists but is not open for this request (recovery re-ask only).");
      }
      rejections.push({ batchId, quantity: unallocated, reasons });
    }
  }

  const acceptedQuantity = lines.reduce((sum, line) => sum + line.quantity, 0);
  const rejectedQuantity = rejections.reduce((sum, rejection) => sum + rejection.quantity, 0);
  const offerId = contentId(`offer-${ngoId ?? "ngo"}`, {
    ngoId,
    issuedAt,
    lines,
    rejections,
    withdrawn: profile.withdrawn === true,
  });
  const offeredText = lines.length
    ? lines.map((line) => `${line.batchId}×${line.quantity} (${line.windowLabel})`).join(", ")
    : "nothing";
  const rejectedText = rejections.length
    ? `; rejects ${rejections.map((r) => `${r.batchId}×${r.quantity}`).join(", ")}`
    : "";
  const summary =
    `Offer ${offerId}: ${ngoName} offers ${offeredText}${rejectedText}; ` +
    `expires ${expiresAt}. Synthetic demo data.`;

  return {
    ok: true,
    offerId,
    ngoId,
    ngoName,
    role: profile.role ?? null,
    lines,
    rejections,
    acceptedQuantity,
    rejectedQuantity,
    pickupArea: request.pickupArea ?? null,
    collectionDeadline: request.collectionDeadline ?? null,
    issuedAt,
    expiresAt,
    provenance: "peer-evaluated",
    demo: true,
    summary,
  };
}

// ---------- transport offers ----------

/**
 * Evaluate a transport request against a volunteer roster. Eligible means
 * available, enough capacity, and an insulated box when one is needed
 * (needed by default — temperature-sensitive food is the safe assumption).
 * Among eligible volunteers the best score wins: ETA weighs most, then
 * capacity fit, so Aarav (ETA 18, cap 50) beats Sana (ETA 22, cap 40) for
 * 40 meals, and Sana is the backup when Aarav is unavailable.
 * `ok` is true only when a volunteer was actually offered.
 */
export function evaluateTransportOffer(volunteersInput, requestInput, now = new Date()) {
  const volunteers = clone(volunteersInput) ?? [];
  const request = clone(requestInput) ?? {};
  const at = resolveNow(now);
  const issuedAt = at.toISOString();
  const expiresAt = addMinutes(at, OFFER_TTL_MINUTES).toISOString();
  const meals = quantityOf({ quantity: request.meals ?? request.quantityMeals ?? request.totalMeals });
  const needsInsulated = request.needsInsulated ?? request.needsInsulation ?? true;

  const candidates = (Array.isArray(volunteers) ? volunteers : []).map((volunteer) => {
    const reasons = [];
    const blockers = [];
    if (volunteer.available !== true) {
      blockers.push(`${volunteer.firstName} is unavailable.`);
    }
    if (!Number.isInteger(meals) || meals < 1) {
      blockers.push("Meals must be a positive whole number.");
    } else if ((Number(volunteer.capacityMeals) || 0) >= meals) {
      reasons.push(`Capacity: can carry ${volunteer.capacityMeals} meals; this pickup has ${meals}.`);
    } else {
      blockers.push(
        `Capacity: can carry ${volunteer.capacityMeals} meals; this pickup has ${meals}.`,
      );
    }
    if (!needsInsulated || volunteer.insulatedBox === true) {
      reasons.push(
        volunteer.insulatedBox ? "Insulated box: yes." : "Insulated box: not required for this pickup.",
      );
    } else {
      blockers.push("No insulated box for temperature-sensitive food.");
    }
    reasons.push(`ETA to pickup: about ${volunteer.etaMinutes} minutes by ${volunteer.vehicleType}.`);

    const eligible = blockers.length === 0;
    const waste = Math.max(0, (Number(volunteer.capacityMeals) || 0) - (Number.isInteger(meals) ? meals : 0));
    const score = eligible
      ? Math.max(0, Math.round(100 - (Number(volunteer.etaMinutes) || 0) * 1.5 - waste * 0.2))
      : 0;
    return { volunteer, eligible, score, reasons, blockers };
  });

  const eligible = candidates
    .filter((candidate) => candidate.eligible)
    .sort(
      (a, b) =>
        b.score - a.score ||
        (a.volunteer.etaMinutes ?? 0) - (b.volunteer.etaMinutes ?? 0) ||
        String(a.volunteer.id).localeCompare(String(b.volunteer.id)),
    );
  const chosen = eligible[0] ?? null;
  const rejections = candidates
    .filter((candidate) => !candidate.eligible)
    .map((candidate) => ({
      volunteerId: candidate.volunteer.id ?? null,
      firstName: candidate.volunteer.firstName ?? null,
      reasons: candidate.blockers,
    }));

  const offerId = contentId("offer-transport", {
    issuedAt,
    meals: Number.isInteger(meals) ? meals : null,
    volunteerId: chosen?.volunteer.id ?? null,
    rejections: rejections.map((r) => r.volunteerId),
  });
  const summary = chosen
    ? `Offer ${offerId}: ${chosen.volunteer.firstName} (${chosen.volunteer.vehicleType}, ` +
      `capacity ${chosen.volunteer.capacityMeals}, ETA ${chosen.volunteer.etaMinutes} min) ` +
      `can carry ${meals} meals; expires ${expiresAt}. Synthetic demo data.`
    : `Offer ${offerId}: no eligible volunteer can carry ${Number.isInteger(meals) ? meals : "?"} meals` +
      `${needsInsulated ? " with an insulated box" : ""}. Synthetic demo data.`;

  return {
    ok: chosen !== null,
    offerId,
    volunteerId: chosen?.volunteer.id ?? null,
    firstName: chosen?.volunteer.firstName ?? null,
    vehicleType: chosen?.volunteer.vehicleType ?? null,
    capacityMeals: chosen?.volunteer.capacityMeals ?? null,
    etaMinutes: chosen?.volunteer.etaMinutes ?? null,
    lines: chosen ? [{ quantity: meals }] : [],
    rejections,
    candidates: candidates.map((candidate) => ({
      volunteerId: candidate.volunteer.id ?? null,
      firstName: candidate.volunteer.firstName ?? null,
      eligible: candidate.eligible,
      score: candidate.score,
      reasons: candidate.reasons,
      blockers: candidate.blockers,
    })),
    pickupArea: request.pickupArea ?? null,
    destinationAreas: Array.isArray(request.destinationAreas) ? request.destinationAreas : [],
    issuedAt,
    expiresAt,
    provenance: "peer-evaluated",
    demo: true,
    summary,
  };
}

// ---------- allocation ----------

/**
 * Deterministic allocation of batches to recorded/evaluated offers.
 * Offer lines are respected exactly and capped per batch, so no batch can
 * be allocated twice even if two offers promise the same meals. Unsafe
 * batches get no lines; expired (or expiry-less, invalidated, withdrawn)
 * offers are ignored with a stated reason. `ok` means every meal is
 * allocated and, when a transport offer was supplied, transport is usable.
 */
export function allocatePlan(input = {}) {
  const { batches: batchesInput, offers: offersInput, transportOffer: transportInput } = clone(input) ?? {};
  const at = resolveNow(input?.now);
  const batches = Array.isArray(batchesInput) ? batchesInput : [];
  const offers = Array.isArray(offersInput) ? offersInput : [];
  const reasons = [];
  const lines = [];
  const scores = [];

  const batchById = new Map();
  const remainingByBatch = new Map();
  const safetyByBatch = new Map();
  let totalMeals = 0;
  for (const batch of batches) {
    const batchId = batchIdOf(batch);
    const quantity = quantityOf(batch);
    if (!batchId || !Number.isInteger(quantity) || quantity < 1) {
      reasons.push(`Ignored a batch with no valid id or quantity (${batchId ?? "unnamed"}).`);
      continue;
    }
    if (batchById.has(batchId)) {
      reasons.push(`Ignored duplicate batch ${batchId}; batch ids must be unique.`);
      continue;
    }
    batchById.set(batchId, batch);
    remainingByBatch.set(batchId, quantity);
    totalMeals += quantity;
    const safety = evaluateBatchSafety(batch, at);
    safetyByBatch.set(batchId, safety);
    if (!safety.ok) {
      reasons.push(`Batch ${batchId} blocked by the safety gate: ${safety.reasons.join(" ")}`);
    }
  }

  const expiredOfferBatchIds = new Set();

  for (const offer of offers) {
    const ngoId = offer?.ngoId ?? null;
    const ngoName = offer?.ngoName ?? ngoId ?? "Unknown kitchen";
    const offerId = offer?.offerId ?? null;
    const offerLines = Array.isArray(offer?.lines) ? offer.lines : [];
    const offeredQuantity = offerLines.reduce(
      (sum, line) => sum + (Number.isInteger(quantityOf(line)) ? quantityOf(line) : 0),
      0,
    );
    const blockers = [];
    const scoreReasons = [];

    const expiry = toDate(offer?.expiresAt);
    let usable = true;
    if (offer?.status === "invalidated" || offer?.status === "withdrawn" || offer?.withdrawn === true) {
      usable = false;
      blockers.push(`Offer ${offerId ?? "(no id)"} from ${ngoName} was invalidated/withdrawn and was ignored.`);
    } else if (!expiry) {
      usable = false;
      blockers.push(`Offer ${offerId ?? "(no id)"} from ${ngoName} has no valid expiry and was ignored.`);
    } else if (expiry.getTime() <= at.getTime()) {
      usable = false;
      blockers.push(
        `Offer ${offerId ?? "(no id)"} from ${ngoName} expired at ${formatTime(expiry)} and was ignored.`,
      );
    }
    if (!usable) {
      for (const line of offerLines) expiredOfferBatchIds.add(batchIdOf(line));
      reasons.push(...blockers);
      scores.push({ subjectId: ngoId, score: 0, reasons: scoreReasons, blockers });
      continue;
    }

    let allocatedFromOffer = 0;
    for (const line of offerLines) {
      const batchId = batchIdOf(line);
      const quantity = quantityOf(line);
      if (!batchId || !batchById.has(batchId)) {
        blockers.push(`Offer line for unknown batch ${batchId ?? "(unnamed)"} was ignored.`);
        continue;
      }
      if (!Number.isInteger(quantity) || quantity < 1) {
        blockers.push(`Offer line for batch ${batchId} has an invalid quantity and was ignored.`);
        continue;
      }
      if (!safetyByBatch.get(batchId)?.ok) {
        blockers.push(`Batch ${batchId} is blocked by the safety gate, so ${ngoName}'s line was not allocated.`);
        continue;
      }
      const remaining = remainingByBatch.get(batchId) ?? 0;
      const take = Math.min(quantity, remaining);
      if (take > 0) {
        lines.push({
          batchId,
          ngoId,
          ngoName,
          quantity: take,
          windowId: line.windowId ?? line.window ?? null,
          windowLabel: line.windowLabel ?? null,
          offerId,
        });
        remainingByBatch.set(batchId, remaining - take);
        allocatedFromOffer += take;
      }
      if (take < quantity) {
        blockers.push(
          `Double allocation prevented: batch ${batchId} had only ${remaining} meal(s) left, ` +
            `so ${quantity - take} of ${ngoName}'s offered meal(s) were not allocated.`,
        );
      }
    }

    for (const rejection of Array.isArray(offer?.rejections) ? offer.rejections : []) {
      const why = Array.isArray(rejection.reasons) ? rejection.reasons.join(" ") : "";
      scoreReasons.push(
        `${ngoName} rejected ${rejection.batchId}×${rejection.quantity}${why ? `: ${why}` : "."}`,
      );
    }
    if (offeredQuantity > 0) {
      scoreReasons.push(
        `${ngoName} offered ${offeredQuantity} meal(s); ${allocatedFromOffer} allocated.`,
      );
    } else {
      scoreReasons.push(`${ngoName} offered no meals.`);
    }
    const score =
      offeredQuantity > 0 ? Math.round((allocatedFromOffer / offeredQuantity) * 100) : 0;
    scores.push({ subjectId: ngoId, score, reasons: scoreReasons, blockers });
    reasons.push(...blockers);
  }

  const unmet = [];
  for (const [batchId, remaining] of remainingByBatch) {
    if (remaining < 1) continue;
    const safety = safetyByBatch.get(batchId);
    const unmetReasons = [];
    if (safety && !safety.ok) {
      unmetReasons.push(...safety.reasons);
    } else {
      const allocated = quantityOf(batchById.get(batchId)) - remaining;
      unmetReasons.push(
        `Only ${allocated} of ${quantityOf(batchById.get(batchId))} meals of batch ${batchId} are allocated; ` +
          "no further valid offer capacity covers the rest.",
      );
      if (expiredOfferBatchIds.has(batchId)) {
        unmetReasons.push("An offer covering this batch was expired, invalidated, or missing its expiry.");
      }
    }
    unmet.push({ batchId, quantity: remaining, reasons: unmetReasons });
  }

  const totalAllocated = lines.reduce((sum, line) => sum + line.quantity, 0);

  let transport = null;
  let transportUsable = transportInput === undefined || transportInput === null;
  if (transportInput) {
    const expiry = toDate(transportInput.expiresAt);
    const transportBlockers = [];
    if (transportInput.ok !== true || !transportInput.volunteerId) {
      transportBlockers.push("No eligible transport volunteer was offered.");
    } else if (!expiry || expiry.getTime() <= at.getTime()) {
      transportBlockers.push("The transport offer has expired or has no valid expiry.");
    } else if (
      Number.isFinite(Number(transportInput.capacityMeals)) &&
      Number(transportInput.capacityMeals) < totalAllocated
    ) {
      transportBlockers.push(
        `Transport capacity (${transportInput.capacityMeals}) is below the allocated ${totalAllocated} meals.`,
      );
    }
    if (transportBlockers.length === 0) {
      transport = {
        volunteerId: transportInput.volunteerId,
        firstName: transportInput.firstName ?? null,
        etaMinutes: transportInput.etaMinutes ?? null,
        offerId: transportInput.offerId ?? null,
      };
      transportUsable = true;
      scores.push({
        subjectId: transport.volunteerId,
        score: 100,
        reasons: [
          `${transport.firstName ?? transport.volunteerId} can carry the allocated ${totalAllocated} meals ` +
            `(ETA ${transport.etaMinutes} min).`,
        ],
        blockers: [],
      });
    } else {
      reasons.push(...transportBlockers);
      scores.push({
        subjectId: transportInput.volunteerId ?? "transport",
        score: 0,
        reasons: [],
        blockers: transportBlockers,
      });
    }
  } else {
    reasons.push("Transport was not evaluated in this allocation.");
  }

  reasons.unshift(`Allocated ${totalAllocated} of ${totalMeals} meals.`);

  return {
    ok: totalMeals > 0 && totalAllocated === totalMeals && transportUsable,
    lines,
    unmet,
    totalAllocated,
    totalMeals,
    scores,
    transport,
    reasons,
    demo: true,
  };
}

// ---------- recorded (agent-reported) offers ----------

/**
 * Validate an offer transcribed by an agent from a peer reply before the
 * engine trusts it (plan section C.3). The peer reply is agent text, not
 * structured truth, so quantities, batch ids, allergen/dietary/category
 * compatibility against the known demo NGO profile, window/total capacity,
 * and expiry are all re-checked. A passing offer is still only
 * "agent-reported" and unverified until a reservation confirms it.
 *
 * `sourceNetworkUrl` is pinned to the named NGO's network path (like the
 * rider check below): an Alpha offer must come from a `.../seva_kitchen_alpha`
 * network URL and a Beta offer from `.../hope_tiffin_beta`, with no query or
 * fragment. The host is not pinned because production origins are stamped at
 * packaging time; the network path is the stable identity.
 */
const NGO_NETWORK_PATHS = {
  "seva-kitchen-alpha": "seva_kitchen_alpha",
  "hope-tiffin-beta": "hope_tiffin_beta",
};
export function validateRecordedOffer(input, batchesInput, now = new Date()) {
  const cloned = clone(input);
  const offer = cloned && typeof cloned === "object" && !Array.isArray(cloned) ? cloned : {};
  const batches = Array.isArray(clone(batchesInput)) ? clone(batchesInput) : [];
  const at = resolveNow(now);
  const problems = [];

  const profile = KNOWN_NGO_PROFILES.find((candidate) => candidate.id === offer.ngoId) ?? null;
  if (!profile) {
    problems.push(`Unknown NGO id: ${offer.ngoId ?? "(missing)"}.`);
  }
  if (typeof offer.offerId !== "string" || offer.offerId.trim() === "") {
    problems.push("Offer id is required.");
  }
  let sourceUrl = null;
  try {
    sourceUrl = new URL(String(offer.sourceNetworkUrl ?? ""));
    if (sourceUrl.protocol !== "http:" && sourceUrl.protocol !== "https:") {
      problems.push("Source network URL must be http(s).");
      sourceUrl = null;
    } else if (sourceUrl.search || sourceUrl.hash) {
      problems.push("Source network URL must not carry a query string or fragment.");
      sourceUrl = null;
    } else if (profile) {
      const expectedPath = `/${NGO_NETWORK_PATHS[profile.id]}`;
      if (sourceUrl.pathname !== expectedPath) {
        problems.push(
          `Source network URL does not match ${profile.name}: offers from this kitchen ` +
            `must come from its ${NGO_NETWORK_PATHS[profile.id]} network.`,
        );
        sourceUrl = null;
      }
    }
  } catch {
    problems.push("Source network URL is missing or invalid.");
  }

  const expiresAt = toDate(offer.expiresAt);
  if (!expiresAt) {
    problems.push("Offer expiry is missing or invalid.");
  } else if (expiresAt.getTime() <= at.getTime()) {
    problems.push(`Offer expired at ${formatTime(expiresAt)}.`);
  }

  const batchById = new Map(batches.map((batch) => [batchIdOf(batch), batch]));
  const rawLines = Array.isArray(offer.lines) ? offer.lines : null;
  const rawRejections = offer.rejections === undefined ? [] : offer.rejections;
  if (rawLines === null) problems.push("Offer lines must be an array.");
  if (!Array.isArray(rawRejections)) problems.push("Offer rejections must be an array when present.");
  if (rawLines !== null && rawLines.length === 0 && (!Array.isArray(rawRejections) || rawRejections.length === 0)) {
    problems.push("Offer has neither accepted lines nor rejections.");
  }

  const lines = [];
  const totalByBatch = new Map();
  const totalByWindow = new Map();
  let totalQuantity = 0;
  for (const line of rawLines ?? []) {
    const batchId = batchIdOf(line);
    const quantity = quantityOf(line);
    const batch = batchId ? batchById.get(batchId) : null;
    if (!batchId || !batch) {
      problems.push(`Offer line names an unknown batch: ${batchId ?? "(unnamed)"}.`);
      continue;
    }
    if (!Number.isInteger(quantity) || quantity < 1) {
      problems.push(`Offer line for batch ${batchId} must be a positive whole number of meals.`);
      continue;
    }
    totalByBatch.set(batchId, (totalByBatch.get(batchId) ?? 0) + quantity);
    totalQuantity += quantity;

    let window = null;
    const windowRef = line.windowId ?? line.window ?? line.windowLabel ?? null;
    if (windowRef !== null && profile) {
      window =
        profile.windows.find((candidate) => candidate.id === windowRef || candidate.label === windowRef) ??
        null;
      if (!window) {
        problems.push(`Offer line for batch ${batchId} names an unknown receiving window: ${windowRef}.`);
      } else {
        totalByWindow.set(window.id, (totalByWindow.get(window.id) ?? 0) + quantity);
      }
    }

    if (profile) {
      // Re-check compatibility from the batch itself, not the transcription.
      for (const reason of batchCompatibilityReasons(profile, batch)) {
        problems.push(`Batch ${batchId} is incompatible with ${profile.name}: ${reason}`);
      }
    }

    lines.push({
      batchId,
      quantity,
      windowId: window?.id ?? line.windowId ?? null,
      windowLabel: window?.label ?? line.windowLabel ?? null,
    });
  }

  for (const [batchId, total] of totalByBatch) {
    const batchQuantity = quantityOf(batchById.get(batchId));
    if (Number.isInteger(batchQuantity) && total > batchQuantity) {
      problems.push(
        `Offer promises ${total} meals of batch ${batchId}, but the batch only has ${batchQuantity}.`,
      );
    }
  }
  if (profile) {
    if (totalQuantity > profile.capacityTotal) {
      problems.push(
        `Offer promises ${totalQuantity} meals, above ${profile.name}'s total capacity of ${profile.capacityTotal}.`,
      );
    }
    for (const [windowId, total] of totalByWindow) {
      const window = profile.windows.find((candidate) => candidate.id === windowId);
      if (window && total > window.capacity) {
        problems.push(
          `Offer promises ${total} meals in ${window.label}, above its capacity of ${window.capacity}.`,
        );
      }
    }
  }

  const rejections = [];
  for (const rejection of Array.isArray(rawRejections) ? rawRejections : []) {
    const batchId = batchIdOf(rejection);
    const quantity = quantityOf(rejection);
    if (!batchId || !batchById.has(batchId)) {
      problems.push(`Offer rejection names an unknown batch: ${batchId ?? "(unnamed)"}.`);
      continue;
    }
    if (rejection.quantity !== undefined && (!Number.isInteger(quantity) || quantity < 1)) {
      problems.push(`Offer rejection for batch ${batchId} must be a positive whole number of meals.`);
      continue;
    }
    rejections.push({
      batchId,
      quantity: Number.isInteger(quantity) ? quantity : null,
      reasons: Array.isArray(rejection.reasons) ? rejection.reasons.map(String) : [],
    });
  }

  if (problems.length) {
    return { ok: false, reason: problems.join(" "), reasons: problems };
  }

  const offeredText = lines.length
    ? lines.map((line) => `${line.batchId}×${line.quantity}`).join(", ")
    : "nothing";
  return {
    ok: true,
    offer: {
      offerId: offer.offerId,
      sourceNetworkUrl: sourceUrl.toString(),
      ngoId: profile.id,
      ngoName: profile.name,
      role: profile.role,
      lines,
      rejections,
      acceptedQuantity: totalQuantity,
      expiresAt: expiresAt.toISOString(),
      provenance: "agent-reported",
      verified: false,
      status: "offered",
      demo: true,
      summary:
        `Recorded offer ${offer.offerId} from ${profile.name}: ${offeredText}; ` +
        `expires ${expiresAt.toISOString()}. Agent-reported, unverified until reservation confirms. ` +
        "Synthetic demo data.",
    },
  };
}

/**
 * Validate a rider offer transcribed from the SwiftSeva peer reply. ok means
 * eligible on the known demo roster, never confirmed: live availability is
 * only checked in the rider site's own assignment window.
 */
export function validateTransportOffer(input, batches, now = new Date()) {
  const cloned = clone(input);
  const offer = cloned && typeof cloned === "object" && !Array.isArray(cloned) ? cloned : {};
  const at = resolveNow(now).getTime();
  const rider = VOLUNTEERS.find((v) => v.id === offer.volunteerId);
  const meals = (batches ?? []).reduce((sum, b) => sum + (quantityOf(b) || 0), 0);
  const expiry = toDate(offer.expiresAt)?.getTime();
  const problems = [];
  if (!String(offer.offerId ?? "").trim()) problems.push("Offer id is required.");
  if (!/^https?:\/\/[^?#]+\/swiftseva_riders$/.test(String(offer.sourceNetworkUrl ?? ""))) {
    problems.push("Rider offers must come from the SwiftSeva network.");
  }
  if (!rider) problems.push("Unknown rider.");
  else {
    if (offer.vehicleType !== rider.vehicleType) problems.push("Vehicle does not match the roster.");
    if (!Number.isInteger(offer.capacityMeals) || offer.capacityMeals > rider.capacityMeals) {
      problems.push("Capacity is missing or above the roster value.");
    } else if (offer.capacityMeals < meals) problems.push(`Capacity is below the ${meals} listed meals.`);
    if (rider.insulatedBox !== true) problems.push("Rider has no insulated box.");
  }
  if (!Number.isInteger(offer.etaMinutes) || offer.etaMinutes < 0) problems.push("ETA is missing.");
  if (!expiry || expiry <= at) problems.push("Offer expiry is missing or past.");
  else if (expiry > at + (OFFER_TTL_MINUTES + 1) * 60000) problems.push("Offer expiry is more than 30 minutes away.");
  if (problems.length) return { ok: false, reason: problems.join(" "), reasons: problems };
  return {
    ok: true,
    offer: { ...offer, ok: true, firstName: rider.firstName, volunteerName: rider.firstName, provenance: "agent-reported", verified: false, status: "offered" },
  };
}
