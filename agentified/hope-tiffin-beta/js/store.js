// Hope Tiffin Trust (NGO Beta) demo store.
// Same-origin localStorage so the page, the bridge frame and the reserve
// window all see one state. No DOM is touched at import time.
// State is per-browser SYNTHETIC demo state, not a real-world ledger.
import { evaluateCapacityOffer, makeId, formatTime } from './core.js';
import { NGO_BETA, DEMO_LABEL } from './demo-data.js';

const DEFAULT_PROFILE = NGO_BETA;
const DEFAULT_STORAGE_KEY = 'rescuemesh:hope-tiffin-beta:ngo-store:v1';
const REF_PREFIX = 'HOPE';
const RESERVATION_MINUTES = 30;
const MEMORY = new Map(); // fallback when localStorage is unavailable

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const asArray = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);
const lower = (v) => String(v == null ? '' : v).trim().toLowerCase();
function firstNumber(obj, keys) {
  for (const k of keys) { const n = Number(obj && obj[k]); if (Number.isFinite(n)) return n; }
  return null;
}
function safeMakeId(prefix) {
  try { const id = makeId(prefix); if (typeof id === 'string' && id.trim()) return id.trim(); } catch (e) { /* fall through */ }
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}
function reference(prefix) {
  const raw = safeMakeId(prefix.toLowerCase()).toUpperCase().replace(/[^A-Z0-9-]/g, '');
  return (raw.startsWith(prefix) ? raw : prefix + '-' + raw).slice(0, 40);
}
export function humanTime(value) {
  if (!value) return '';
  try { const t = formatTime(value); if (typeof t === 'string' && t.trim()) return t; } catch (e) { /* fall through */ }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString();
}

// ---- profile normalisation (tolerant of shared demo-data field aliases) ----
export function profileWindows(profile) {
  const raw = asArray(profile.windows || profile.receivingWindows || profile.capacityWindows);
  if (raw.length) return raw;
  const cap = firstNumber(profile, ['capacityTotal', 'totalCapacity', 'capacityMeals'])
    ?? (isObj(profile.capacity) ? firstNumber(profile.capacity, ['total', 'capacityTotal']) : null) ?? 0;
  return [{ id: 'window-1', label: 'Receiving window', capacity: cap }];
}
export function normaliseWindow(w, i) {
  const id = String(w.id || w.windowId || ('window-' + (i + 1)));
  const label = String(w.label || w.name || w.title || id);
  const capacity = firstNumber(w, ['capacity', 'capacityMeals', 'totalCapacity', 'meals', 'limit', 'available', 'availableMeals']) ?? 0;
  return {
    id, windowId: id, label, capacity,
    recoveryOnly: Boolean(w.recoveryOnly || w.recovery_only || w.isRecoveryWindow || w.opensAfterRecoveryOnly || /recovery/i.test(label)),
    opensAt: w.opensAt || w.start || w.startTime || null,
    closesAt: w.closesAt || w.end || w.endTime || null,
    timeLabel: w.timeLabel || w.hours || null,
    storage: w.storage || null,
  };
}
export function profileSummary(profile) {
  const dietary = isObj(profile.dietaryAcceptance) ? profile.dietaryAcceptance
    : isObj(profile.dietary) ? profile.dietary : {};
  const restrictions = asArray(profile.allergenRestrictions || profile.restrictions || profile.allergen_restrictions)
    .map(lower).filter(Boolean);
  const dairyFree = Boolean(profile.dairyFree || dietary.dairyFree || restrictions.includes('milk'));
  return {
    id: String(profile.id || profile.ngoId || 'hope-tiffin-beta'),
    name: String(profile.name || 'Hope Tiffin Trust'),
    role: String(profile.role || 'NGO Beta'),
    area: String(profile.area || (isObj(profile.location) ? profile.location.area : '') || ''),
    acceptedCategories: asArray(profile.acceptedCategories || profile.categories).map(String),
    acceptedDietary: asArray(profile.acceptedDietary || dietary.accepted || dietary.types).map(String)
      .concat(Object.entries(dietary).filter(([, v]) => v === true).map(([k]) => k)),
    vegetarianOnly: Boolean(profile.vegetarianOnly || dietary.vegetarianOnly || dietary.nonVegetarian === false),
    dairyFree,
    allergenRestrictions: restrictions,
    storageFacilities: asArray(profile.storageFacilities || profile.storage).map(String),
    confirmationStatus: profile.confirmationStatus || null,
    demo: true,
  };
}
function normaliseBatches(request) {
  const raw = asArray(isObj(request) ? (request.batches || request.items || request.lines) : []);
  return raw.filter(isObj).map((b) => ({
    batchId: String(b.batchId || b.id || 'custom'),
    quantity: Math.trunc(Number(b.quantity ?? b.meals ?? b.quantityMeals ?? 0)),
    allergens: asArray(b.allergens).map((a) => lower(a).replace(/_/g, '-')).filter(Boolean),
    vegetarian: b.vegetarian !== false && lower(b.dietary) !== 'non-vegetarian' && lower(b.dietary) !== 'non-veg',
    vegan: Boolean(b.vegan),
    category: String(b.category || (b.vegetarian === false ? 'non-vegetarian' : 'vegetarian')),
  }));
}
function normaliseLines(input) {
  const raw = asArray(isObj(input) ? (input.lines || input.items) : []);
  if (raw.length) return raw.filter(isObj).map((l) => ({
    batchId: String(l.batchId || l.id || 'custom'),
    quantity: Math.trunc(Number(l.quantity ?? l.meals ?? 0)),
    windowId: l.windowId || l.window || null,
  }));
  if (isObj(input) && (input.quantity != null || input.meals != null)) {
    return [{ batchId: String(input.batchId || 'custom'),
      quantity: Math.trunc(Number(input.quantity ?? input.meals)),
      windowId: input.windowId || input.window || null }];
  }
  return [];
}

export class NgoStore {
  constructor(profile = DEFAULT_PROFILE, storageKey = DEFAULT_STORAGE_KEY) {
    this.profile = isObj(profile) ? profile : DEFAULT_PROFILE;
    this.storageKey = storageKey || DEFAULT_STORAGE_KEY;
    this.summary = profileSummary(this.profile);
  }
  _readRaw() {
    try {
      if (typeof localStorage !== 'undefined') return localStorage.getItem(this.storageKey);
    } catch (e) { /* memory fallback */ }
    return MEMORY.has(this.storageKey) ? MEMORY.get(this.storageKey) : null;
  }
  _writeRaw(value) {
    try {
      if (typeof localStorage !== 'undefined') { localStorage.setItem(this.storageKey, value); return; }
    } catch (e) { /* memory fallback */ }
    MEMORY.set(this.storageKey, value);
  }
  _removeRaw() {
    try { if (typeof localStorage !== 'undefined') localStorage.removeItem(this.storageKey); } catch (e) { /* ignore */ }
    MEMORY.delete(this.storageKey);
  }
  _seed() {
    return { version: 1, withdrawn: Boolean(this.profile.withdrawn),
      windowCapacityOverrides: {}, reservations: [], reservedByWindow: {} };
  }
  _load() {
    let state = null;
    try { const raw = this._readRaw(); if (raw) state = JSON.parse(raw); } catch (e) { state = null; }
    if (!isObj(state) || !Array.isArray(state.reservations)) state = this._seed();
    state.version = Number(state.version) || 1;
    state.withdrawn = Boolean(state.withdrawn);
    state.windowCapacityOverrides = isObj(state.windowCapacityOverrides) ? state.windowCapacityOverrides : {};
    const now = Date.now();
    let changed = false;
    for (const r of state.reservations) {
      if ((r.status === 'held' || r.status === 'confirmed') && r.expiresAt && Date.parse(r.expiresAt) <= now) {
        r.status = 'expired'; changed = true;
      }
    }
    state.reservedByWindow = this._reservedByWindow(state);
    if (changed) { state.version += 1; this._save(state); }
    return state;
  }
  _save(state) {
    state.reservedByWindow = this._reservedByWindow(state);
    this._writeRaw(JSON.stringify(state));
  }
  _active(state) {
    return state.reservations.filter((r) => r.status === 'held' || r.status === 'confirmed');
  }
  _reservedByWindow(state) {
    const out = {};
    for (const r of this._active(state)) {
      for (const l of asArray(r.lines)) {
        if (l.windowId) out[l.windowId] = (out[l.windowId] || 0) + (Number(l.quantity) || 0);
      }
    }
    return out;
  }
  windowViews(state = this._load()) {
    const reserved = this._reservedByWindow(state);
    return profileWindows(this.profile).map((w, i) => {
      const n = normaliseWindow(w, i);
      const override = state.windowCapacityOverrides[n.id];
      const capacity = override == null ? n.capacity : Number(override);
      const res = reserved[n.id] || 0;
      return { ...n, capacity, reserved: res, available: Math.max(0, capacity - res) };
    });
  }
  getState() {
    const state = this._load();
    return clone({
      version: state.version, withdrawn: state.withdrawn,
      reservedByWindow: state.reservedByWindow,
      reservations: state.reservations,
      windowCapacityOverrides: state.windowCapacityOverrides,
      windows: this.windowViews(state), profile: this.summary,
    });
  }
  getPublicState() {
    const state = this._load();
    const windows = this.windowViews(state);
    const total = windows.reduce((s, w) => s + w.capacity, 0);
    const reserved = windows.reduce((s, w) => s + w.reserved, 0);
    const immediate = windows.filter((w) => !w.recoveryOnly);
    const recovery = windows.filter((w) => w.recoveryOnly);
    const active = this._active(state);
    const now = new Date();
    return {
      ok: true, demo: true, synthetic: true, demoLabel: DEMO_LABEL,
      dataNote: 'Synthetic demo data. Capacity and reservations are per-browser demo state on this site origin, not a shared real-world ledger.',
      profile: { ...this.summary },
      ngoId: this.summary.id, name: this.summary.name, role: this.summary.role, area: this.summary.area,
      withdrawn: state.withdrawn,
      capacity: { total, reserved, available: Math.max(0, total - reserved),
        immediateAvailable: immediate.reduce((s, w) => s + w.available, 0),
        recoveryAvailable: recovery.reduce((s, w) => s + w.available, 0) },
      windows,
      acceptance: { acceptedCategories: this.summary.acceptedCategories,
        acceptedDietary: this.summary.acceptedDietary,
        vegetarianOnly: this.summary.vegetarianOnly, dairyFree: this.summary.dairyFree,
        allergenRestrictions: this.summary.allergenRestrictions,
        storageFacilities: this.summary.storageFacilities },
      allergenRestrictions: this.summary.allergenRestrictions,
      acceptedCategories: this.summary.acceptedCategories,
      storageFacilities: this.summary.storageFacilities,
      reservations: active.map((r) => ({ reference: r.reference, lines: clone(r.lines),
        totalMeals: r.totalMeals, status: r.status, expiresAt: r.expiresAt,
        expiresAtHuman: humanTime(r.expiresAt) })),
      reservationsSummary: { activeCount: active.length,
        activeMeals: active.reduce((s, r) => s + (Number(r.totalMeals) || 0), 0) },
      operatorNote: state.note || null,
      version: state.version,
      today: now.toISOString().slice(0, 10), now: now.toISOString(), nowHuman: humanTime(now.toISOString()),
    };
  }
  _effectiveProfile(state, includeSecondWindow) {
    // Hand the shared engine the published profile shape: original window
    // capacities (portal overrides applied), boolean availability and the
    // recovery flag intact, plus reservedByWindow so it subtracts holds.
    // The engine itself gates the recovery window on includeSecondWindow.
    const profile = clone(this.profile);
    const views = this.windowViews(state);
    profile.withdrawn = state.withdrawn;
    const adjusted = profileWindows(profile).map((w, i) => {
      const view = views[i];
      return { ...w, id: view.id, label: view.label, capacity: view.capacity,
        recoveryOnly: view.recoveryOnly,
        opensAfterRecoveryOnly: view.recoveryOnly,
        available: !view.recoveryOnly };
    });
    profile.windows = adjusted;
    if (Array.isArray(profile.receivingWindows)) profile.receivingWindows = adjusted;
    if (Array.isArray(profile.capacityWindows)) profile.capacityWindows = adjusted;
    profile.capacityTotal = views.reduce((sum, w) => sum + w.capacity, 0);
    profile.reservedByWindow = { ...this._reservedByWindow(state) };
    profile.allergenRestrictions = this.summary.allergenRestrictions;
    profile.dairyFree = this.summary.dairyFree;
    profile.vegetarianOnly = this.summary.vegetarianOnly;
    return profile;
  }
  _batchBlockers(batch) {
    const reasons = [];
    if (!Number.isFinite(batch.quantity) || batch.quantity < 1) reasons.push('Quantity must be at least 1 meal.');
    if (batch.allergens.includes('unknown')) reasons.push('Allergens are unknown; undeclared allergens are never accepted.');
    for (const a of batch.allergens) {
      if (this.summary.allergenRestrictions.includes(a)) {
        reasons.push('Contains ' + a + ', which ' + this.summary.name + ' cannot accept (allergen restriction: ' + a + ').');
      }
    }
    if (this.summary.dairyFree && batch.allergens.includes('milk') && !this.summary.allergenRestrictions.includes('milk')) {
      reasons.push('Contains milk; ' + this.summary.name + ' is dairy-free.');
    }
    if (this.summary.vegetarianOnly && !batch.vegetarian) {
      reasons.push(this.summary.name + ' accepts vegetarian food only.');
    }
    return reasons;
  }
  _fallbackOffer(state, request, batches, now) {
    const includeSecond = Boolean(request.includeSecondWindow);
    const windows = this.windowViews(state)
      .filter((w) => includeSecond || !w.recoveryOnly)
      .sort((a, b) => Number(a.recoveryOnly) - Number(b.recoveryOnly));
    const remaining = new Map(windows.map((w) => [w.id, w.available]));
    const lines = []; const rejections = [];
    for (const batch of batches) {
      const blockers = this._batchBlockers(batch);
      if (blockers.length) { rejections.push({ batchId: batch.batchId, quantity: batch.quantity, reasons: blockers }); continue; }
      let left = batch.quantity;
      for (const w of windows) {
        if (left <= 0) break;
        const take = Math.min(left, remaining.get(w.id) || 0);
        if (take > 0) {
          lines.push({ batchId: batch.batchId, quantity: take, windowId: w.id, windowLabel: w.label });
          remaining.set(w.id, remaining.get(w.id) - take); left -= take;
        }
      }
      if (left > 0) {
        rejections.push({ batchId: batch.batchId, quantity: left, reasons: [
          'Only ' + (batch.quantity - left) + ' of ' + batch.quantity + ' meals fit the available receiving capacity'
          + (includeSecond ? '.' : ' in the first receiving window.') ] });
      }
    }
    return { lines, rejections };
  }
  _offerSummary(offer) {
    const lineText = offer.lines.length
      ? offer.lines.map((l) => l.batchId + ' x' + l.quantity + ' in ' + (l.windowLabel || l.windowId) + ' (' + l.windowId + ')').join('; ')
      : 'none';
    const rejText = offer.rejections.length
      ? offer.rejections.map((r) => r.batchId + ': ' + asArray(r.reasons).join(' ')).join('; ')
      : 'none';
    return 'Offer ID: ' + offer.offerId + ' | Lines: ' + lineText + ' | Rejections: ' + rejText
      + ' | Expires: ' + offer.expiresAt + ' (' + humanTime(offer.expiresAt) + ')'
      + ' | Summary: ' + this.summary.name + ' (' + this.summary.role + ') can take '
      + offer.lines.reduce((s, l) => s + l.quantity, 0) + ' meals in this offer.';
  }
  evaluateOffer(request = {}) {
    const state = this._load();
    const now = new Date();
    const batches = normaliseBatches(request);
    const expiresAt = new Date(now.getTime() + RESERVATION_MINUTES * 60000).toISOString();
    const base = { offerId: safeMakeId('offer'), ngoId: this.summary.id,
      ngoName: this.summary.name, role: this.summary.role, lines: [], rejections: [],
      issuedAt: now.toISOString(), expiresAt, expiresAtHuman: humanTime(expiresAt),
      withdrawn: state.withdrawn, version: state.version, demo: true, demoLabel: DEMO_LABEL };
    if (!batches.length) {
      return { ...base, ok: false, reason: 'No batches were supplied to evaluate.',
        summary: 'Offer ID: ' + base.offerId + ' | Lines: none | Rejections: no batches supplied | Expires: ' + expiresAt };
    }
    if (state.withdrawn) {
      const offer = { ...base, ok: false,
        reason: this.summary.name + ' has withdrawn and cannot accept food right now.',
        rejections: batches.map((b) => ({ batchId: b.batchId, quantity: b.quantity,
          reasons: [this.summary.name + ' has withdrawn (demo failure injection) and is not accepting food.'] })) };
      offer.summary = this._offerSummary(offer);
      return offer;
    }
    const includeSecond = Boolean(request.includeSecondWindow);
    const coreRequest = { batches, pickupArea: String(request.pickupArea || ''),
      collectionDeadline: request.collectionDeadline || null, includeSecondWindow: includeSecond };
    let result = null;
    for (const nowArg of [now, now.getTime(), now.toISOString()]) {
      try {
        const r = evaluateCapacityOffer(this._effectiveProfile(state, includeSecond), clone(coreRequest), nowArg);
        if (isObj(r) && Array.isArray(r.lines)) { result = r; break; }
      } catch (e) { /* try next clock shape, then fallback */ }
    }
    if (!result) result = this._fallbackOffer(state, coreRequest, batches, now);
    // Post-validate whatever the shared engine returned against live state:
    // allergen/dietary blockers, recovery-window gating, window capacity.
    const views = new Map(this.windowViews(state).map((w) => [w.id, w]));
    const batchById = new Map(batches.map((b) => [b.batchId, b]));
    const used = new Map(); const lines = [];
    const rejections = asArray(result.rejections).filter(isObj).map((r) => ({
      batchId: String(r.batchId || 'custom'), quantity: Number(r.quantity) || undefined,
      reasons: asArray(r.reasons || r.reason).map(String).filter(Boolean) }));
    const rejectedIds = new Set(rejections.map((r) => r.batchId));
    for (const rawLine of asArray(result.lines)) {
      if (!isObj(rawLine)) continue;
      const batchId = String(rawLine.batchId || rawLine.id || 'custom');
      const batch = batchById.get(batchId);
      let quantity = Math.trunc(Number(rawLine.quantity ?? rawLine.meals ?? 0));
      if (quantity < 1) continue;
      if (batch) {
        const blockers = this._batchBlockers(batch);
        if (blockers.length) {
          if (!rejectedIds.has(batchId)) { rejections.push({ batchId, quantity: batch.quantity, reasons: blockers }); rejectedIds.add(batchId); }
          continue;
        }
        quantity = Math.min(quantity, batch.quantity);
      }
      let windowId = rawLine.windowId || rawLine.window || null;
      if (!windowId || !views.has(windowId)) {
        const first = [...views.values()].find((w) => (includeSecond || !w.recoveryOnly) && w.available > (used.get(w.id) || 0));
        windowId = first ? first.id : null;
      }
      if (!windowId) continue;
      const view = views.get(windowId);
      if (view.recoveryOnly && !includeSecond) {
        if (!rejectedIds.has(batchId)) {
          rejections.push({ batchId, quantity, reasons: ['The second window is a recovery window and opens only on a recovery re-ask (includeSecondWindow).'] });
          rejectedIds.add(batchId);
        }
        continue;
      }
      const room = view.available - (used.get(windowId) || 0);
      if (room <= 0) continue;
      quantity = Math.min(quantity, room);
      used.set(windowId, (used.get(windowId) || 0) + quantity);
      lines.push({ batchId, quantity, windowId, windowLabel: rawLine.windowLabel || view.label });
    }
    // Any requested batch neither accepted nor rejected gets an honest reason.
    for (const batch of batches) {
      const accepted = lines.filter((l) => l.batchId === batch.batchId).reduce((s, l) => s + l.quantity, 0);
      if (accepted < batch.quantity && !rejectedIds.has(batch.batchId)) {
        const blockers = this._batchBlockers(batch);
        rejections.push({ batchId: batch.batchId, quantity: batch.quantity - accepted,
          reasons: blockers.length ? blockers : ['Available receiving capacity cannot take the remaining '
            + (batch.quantity - accepted) + ' meals' + (includeSecond ? '.' : ' in the first receiving window.')] });
      }
    }
    const offer = { ...base,
      offerId: typeof result.offerId === 'string' && result.offerId ? result.offerId : base.offerId,
      ok: lines.length > 0, lines, rejections,
      expiresAt: typeof result.expiresAt === 'string' && result.expiresAt ? result.expiresAt : expiresAt };
    offer.expiresAtHuman = humanTime(offer.expiresAt);
    offer.totalMeals = lines.reduce((s, l) => s + l.quantity, 0);
    offer.acceptedQuantity = offer.totalMeals;
    offer.rejectedQuantity = rejections.reduce((s, r) => s + (Number(r.quantity) || 0), 0);
    offer.provenance = 'peer-evaluated';
    offer.summary = this._offerSummary(offer);
    if (!offer.ok) offer.reason = offer.rejections[0] ? offer.rejections[0].reasons.join(' ') : 'No capacity is available for these batches.';
    return offer;
  }
  checkReservation(input = {}) {
    const state = this._load();
    const lines = normaliseLines(input);
    const reasons = [];
    if (state.withdrawn) reasons.push(this.summary.name + ' has withdrawn and cannot take reservations right now.');
    if (!lines.length) reasons.push('No reservation lines were supplied.');
    const views = new Map(this.windowViews(state).map((w) => [w.id, w]));
    const wanted = new Map(); const resolved = [];
    for (const line of lines) {
      if (!Number.isFinite(line.quantity) || line.quantity < 1 || line.quantity > 500) {
        reasons.push('Quantity for ' + line.batchId + ' must be between 1 and 500 meals.'); continue;
      }
      let windowId = line.windowId;
      if (windowId && !views.has(windowId)) {
        const alias = /^window-(\d+)$/.exec(String(windowId));
        if (alias) windowId = [...views.keys()][Number(alias[1]) - 1] || windowId;
      }
      if (!windowId) {
        const first = [...views.values()].find((w) => !w.recoveryOnly && w.available > (wanted.get(w.id) || 0));
        windowId = first ? first.id : null;
      }
      if (!windowId || !views.has(windowId)) { reasons.push('Unknown receiving window: ' + String(line.windowId) + '.'); continue; }
      wanted.set(windowId, (wanted.get(windowId) || 0) + line.quantity);
      resolved.push({ batchId: line.batchId, quantity: line.quantity, windowId,
        windowLabel: views.get(windowId).label });
    }
    for (const [windowId, qty] of wanted) {
      const view = views.get(windowId);
      if (qty > view.available) {
        reasons.push('Window ' + view.label + ' has ' + view.available + ' meals of room left, not ' + qty + '.');
      }
    }
    if (reasons.length) return { ok: false, reason: reasons[0], reasons, version: state.version };
    const totalMeals = resolved.reduce((s, l) => s + l.quantity, 0);
    return { ok: true, lines: resolved, totalMeals, version: state.version,
      reservationExpiresInMinutes: RESERVATION_MINUTES,
      summary: 'Reserve ' + totalMeals + ' meals at ' + this.summary.name + ' (' + this.summary.role + '): '
        + resolved.map((l) => l.batchId + ' x' + l.quantity + ' in ' + l.windowLabel).join('; ')
        + '. The hold expires ' + RESERVATION_MINUTES + ' minutes after confirmation.' };
  }
  reserve(input = {}) {
    const state = this._load();
    const idempotencyKey = input && input.idempotencyKey ? String(input.idempotencyKey) : null;
    if (idempotencyKey) {
      const existing = state.reservations.find((r) => r.idempotencyKey === idempotencyKey);
      if (existing) {
        return { ok: true, duplicate: true, reference: existing.reference, code: existing.reference,
          lines: clone(existing.lines), totalMeals: existing.totalMeals, status: existing.status,
          expiresAt: existing.expiresAt, expiresAtHuman: humanTime(existing.expiresAt),
          version: state.version, summary: existing.summary,
          note: 'Duplicate idempotency key: the original reservation was returned and capacity was not held twice.' };
      }
    }
    if (input && input.expectedVersion != null && Number(input.expectedVersion) !== state.version) {
      return { ok: false, reason: 'Stale state version: expected ' + input.expectedVersion
        + ' but current version is ' + state.version + '. Re-check before reserving.',
        reasons: ['Stale expectedVersion.'], version: state.version };
    }
    const check = this.checkReservation(input);
    if (!check.ok) return check;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + RESERVATION_MINUTES * 60000).toISOString();
    const ref = reference(REF_PREFIX);
    // Note: any visitor name in the input is deliberately NOT stored or returned.
    const reservation = { reference: ref, lines: check.lines, totalMeals: check.totalMeals,
      offerId: input && input.offerId ? String(input.offerId) : null,
      idempotencyKey, status: 'held', createdAt: now.toISOString(), expiresAt,
      summary: 'Reservation ' + ref + ' at ' + this.summary.name + ' (' + this.summary.role + '): '
        + check.lines.map((l) => l.batchId + ' x' + l.quantity + ' in ' + l.windowLabel).join('; ')
        + '. Expires ' + expiresAt + ' (' + humanTime(expiresAt) + ').' };
    state.reservations.push(reservation);
    state.version += 1;
    this._save(state);
    return { ok: true, duplicate: false, reference: ref, code: ref, lines: clone(check.lines),
      totalMeals: check.totalMeals, status: 'held', expiresAt, expiresAtHuman: humanTime(expiresAt),
      version: state.version, summary: reservation.summary,
      note: 'Demo reservation held in per-browser state on this site origin; it expires in ' + RESERVATION_MINUTES + ' minutes.' };
  }
  updateCapacity(input = {}) {
    if (!isObj(input)) return { ok: false, reason: 'Capacity update must be an object.' };
    const state = this._load();
    const views = new Map(this.windowViews(state).map((w) => [w.id, w]));
    const updates = [];
    const collect = (windowId, capacity) => updates.push({ windowId: String(windowId), capacity: Math.trunc(Number(capacity)) });
    for (const w of asArray(input.windows)) if (isObj(w)) collect(w.windowId || w.id, w.capacity ?? w.capacityMeals);
    const byWindow = input.windowCapacities || input.capacityByWindow;
    if (isObj(byWindow)) for (const [k, v] of Object.entries(byWindow)) collect(k, v);
    if (input.windowId != null && input.capacity != null) collect(input.windowId, input.capacity);
    if (!updates.length && input.capacity != null && views.size === 1) collect([...views.keys()][0], input.capacity);
    for (const u of updates) {
      const view = views.get(u.windowId);
      if (!view) return { ok: false, reason: 'Unknown receiving window: ' + u.windowId + '.' };
      if (!Number.isFinite(u.capacity) || u.capacity < 0 || u.capacity > 500) {
        return { ok: false, reason: 'Capacity for ' + view.label + ' must be between 0 and 500 meals.' };
      }
      if (u.capacity < view.reserved) {
        return { ok: false, reason: 'Capacity for ' + view.label + ' cannot go below the ' + view.reserved + ' meals already reserved.' };
      }
    }
    let changed = false;
    for (const u of updates) { state.windowCapacityOverrides[u.windowId] = u.capacity; changed = true; }
    if (typeof input.withdrawn === 'boolean' && input.withdrawn !== state.withdrawn) {
      state.withdrawn = input.withdrawn; changed = true;
    }
    if (typeof input.note === 'string') { state.note = input.note.slice(0, 120); changed = true; }
    if (changed) { state.version += 1; this._save(state); }
    return { ok: true, changed, withdrawn: state.withdrawn, version: state.version,
      summary: this.summary.name + ' is now ' + (state.withdrawn ? 'withdrawn and not accepting food.' : 'open for receiving.'),
      state: this.getPublicState() };
  }
  setWithdrawn(withdrawn) { return this.updateCapacity({ withdrawn: Boolean(withdrawn) }); }
  reset() {
    this._removeRaw();
    const state = this._seed();
    this._save(state);
    return { ok: true, summary: 'Demo state reset to the published seed for ' + this.summary.name + '.',
      state: this.getPublicState() };
  }
}
export function createNgoStore(profile, storageKey) { return new NgoStore(profile, storageKey); }
export const store = new NgoStore();
export default store;
