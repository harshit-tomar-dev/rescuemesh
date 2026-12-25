// SwiftSeva Riders (Volunteer Transport) demo store.
// Same-origin localStorage so the page, the bridge frame and the assign
// window all see one state. No DOM is touched at import time.
// State is per-browser SYNTHETIC demo state, not a real-world ledger.
import { evaluateTransportOffer, makeId, formatTime } from './core.js';
import { VOLUNTEERS, DEMO_LABEL } from './demo-data.js';

const DEFAULT_VOLUNTEERS = VOLUNTEERS;
const DEFAULT_STORAGE_KEY = 'rescuemesh:swiftseva-riders:transport-store:v1';
const ASSIGNMENT_MINUTES = 60;
const MEMORY = new Map();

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
export function normaliseVolunteer(v) {
  const firstName = String(v.firstName || (v.name ? String(v.name).split(' ')[0] : '') || v.id || 'Rider');
  // volunteerId is the first-name slug so bridge schemas can enumerate it;
  // the demo-data id is kept as sourceId and also resolves in lookups.
  const volunteerId = lower(firstName).replace(/[^a-z0-9-]/g, '') || lower(v.id);
  const insulated = v.insulatedBox ?? v.insulated ?? v.hasInsulatedBox ?? v.insulation;
  return {
    volunteerId, id: volunteerId, sourceId: v.id != null ? String(v.id) : volunteerId,
    firstName,
    vehicleType: String(v.vehicleType || v.vehicle || 'vehicle'),
    capacityMeals: firstNumber(v, ['capacityMeals', 'capacity', 'maxMeals', 'meals']) ?? 0,
    insulatedBox: Boolean(insulated), insulated: Boolean(insulated),
    etaMinutes: firstNumber(v, ['etaMinutes', 'eta', 'etaMins']),
    serviceArea: String(v.serviceArea || v.area || ''),
    available: v.available !== false,
    backup: Boolean(v.backup || v.isBackup),
    demo: true,
  };
}

export class TransportStore {
  constructor(volunteers = DEFAULT_VOLUNTEERS, storageKey = DEFAULT_STORAGE_KEY) {
    this.volunteers = asArray(volunteers).filter(isObj).map(normaliseVolunteer);
    this.storageKey = storageKey || DEFAULT_STORAGE_KEY;
  }
  _readRaw() {
    try { if (typeof localStorage !== 'undefined') return localStorage.getItem(this.storageKey); }
    catch (e) { /* memory fallback */ }
    return MEMORY.has(this.storageKey) ? MEMORY.get(this.storageKey) : null;
  }
  _writeRaw(value) {
    try { if (typeof localStorage !== 'undefined') { localStorage.setItem(this.storageKey, value); return; } }
    catch (e) { /* memory fallback */ }
    MEMORY.set(this.storageKey, value);
  }
  _removeRaw() {
    try { if (typeof localStorage !== 'undefined') localStorage.removeItem(this.storageKey); } catch (e) { /* ignore */ }
    MEMORY.delete(this.storageKey);
  }
  _seed() { return { version: 1, availabilityOverrides: {}, assignments: [] }; }
  _load() {
    let state = null;
    try { const raw = this._readRaw(); if (raw) state = JSON.parse(raw); } catch (e) { state = null; }
    if (!isObj(state) || !Array.isArray(state.assignments)) state = this._seed();
    state.version = Number(state.version) || 1;
    state.availabilityOverrides = isObj(state.availabilityOverrides) ? state.availabilityOverrides : {};
    const now = Date.now(); let changed = false;
    for (const a of state.assignments) {
      if (a.status === 'assigned' && a.expiresAt && Date.parse(a.expiresAt) <= now) {
        a.status = 'expired'; changed = true;
      }
    }
    if (changed) { state.version += 1; this._save(state); }
    return state;
  }
  _save(state) { this._writeRaw(JSON.stringify(state)); }
  _active(state) { return state.assignments.filter((a) => a.status === 'assigned'); }
  volunteerViews(state = this._load()) {
    const assignedIds = new Set(this._active(state).map((a) => a.volunteerId));
    return this.volunteers.map((v) => {
      const override = state.availabilityOverrides[v.volunteerId];
      const available = override == null ? v.available : Boolean(override);
      const assigned = assignedIds.has(v.volunteerId);
      return { ...v, available, assigned,
        status: assigned ? 'assigned' : available ? 'available' : 'unavailable' };
    });
  }
  _resolve(views, key) {
    const k = lower(key);
    if (!k) return null;
    return views.find((v) => lower(v.volunteerId) === k || lower(v.sourceId) === k
      || lower(v.firstName) === k || k.includes(lower(v.firstName))) || null;
  }
  getState() {
    const state = this._load();
    return clone({ version: state.version,
      availabilityOverrides: state.availabilityOverrides,
      assignments: state.assignments, volunteers: this.volunteerViews(state) });
  }
  getPublicState() {
    const state = this._load();
    const volunteers = this.volunteerViews(state);
    const active = this._active(state);
    const now = new Date();
    return {
      ok: true, demo: true, synthetic: true, demoLabel: DEMO_LABEL,
      dataNote: 'Synthetic demo data. Roster availability and assignments are per-browser demo state on this site origin, not a shared real-world ledger. No phone numbers or live GPS exist here.',
      name: 'SwiftSeva Riders', role: 'Volunteer Transport',
      volunteers: volunteers.map((v) => ({ volunteerId: v.volunteerId, firstName: v.firstName,
        vehicleType: v.vehicleType, capacityMeals: v.capacityMeals,
        insulatedBox: v.insulatedBox, etaMinutes: v.etaMinutes, serviceArea: v.serviceArea,
        available: v.available, assigned: v.assigned, status: v.status, backup: v.backup, demo: true })),
      availableCount: volunteers.filter((v) => v.available && !v.assigned).length,
      assignments: active.map((a) => ({ reference: a.reference, volunteerId: a.volunteerId,
        firstName: a.firstName, meals: a.meals, pickupArea: a.pickupArea,
        destinationAreas: clone(a.destinationAreas), status: a.status,
        expiresAt: a.expiresAt, expiresAtHuman: humanTime(a.expiresAt) })),
      assignmentsSummary: { activeCount: active.length },
      version: state.version,
      today: now.toISOString().slice(0, 10), now: now.toISOString(), nowHuman: humanTime(now.toISOString()),
    };
  }
  _blockers(view, meals, needsInsulated) {
    const reasons = [];
    if (!view.available) reasons.push(view.firstName + ' is marked unavailable.');
    if (view.assigned) reasons.push(view.firstName + ' already has an active demo assignment.');
    if (view.capacityMeals < meals) {
      reasons.push(view.firstName + ' can carry ' + view.capacityMeals + ' meals, not ' + meals + '.');
    }
    if (needsInsulated && !view.insulatedBox) {
      reasons.push(view.firstName + ' has no insulated box, which this food needs.');
    }
    return reasons;
  }
  _normaliseRequest(request) {
    const r = isObj(request) ? request : {};
    return {
      meals: Math.trunc(Number(r.meals ?? r.quantity ?? r.quantityMeals ?? 0)),
      pickupArea: String(r.pickupArea || r.area || ''),
      needsInsulated: r.needsInsulated ?? r.insulated ?? r.requiresInsulated ?? true,
      destinationAreas: asArray(r.destinationAreas || r.destinations).map(String).filter(Boolean),
    };
  }
  _offerSummary(offer) {
    const rejText = offer.rejections.length
      ? offer.rejections.map((r) => (r.firstName || r.volunteerId) + ': ' + asArray(r.reasons).join(' ')).join('; ')
      : 'none';
    const who = offer.volunteerId
      ? offer.firstName + ' (' + offer.volunteerId + ')' : 'no eligible rider';
    return 'Offer ID: ' + offer.offerId + ' | Rider: ' + who + ' | Meals: ' + offer.meals
      + ' | Rejections: ' + rejText + ' | Expires: ' + offer.expiresAt
      + ' (' + humanTime(offer.expiresAt) + ') | Summary: SwiftSeva Riders '
      + (offer.volunteerId ? 'offers ' + offer.firstName + ' for this pickup.' : 'has no eligible rider for this pickup right now.');
  }
  evaluateOffer(request = {}) {
    const state = this._load();
    const req = this._normaliseRequest(request);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 30 * 60000).toISOString();
    const views = this.volunteerViews(state);
    const base = { offerId: safeMakeId('offer'), volunteerId: null, firstName: null,
      meals: req.meals, pickupArea: req.pickupArea, needsInsulated: Boolean(req.needsInsulated),
      destinationAreas: req.destinationAreas, rejections: [], issuedAt: now.toISOString(),
      expiresAt, expiresAtHuman: humanTime(expiresAt), version: state.version,
      demo: true, demoLabel: DEMO_LABEL };
    if (!Number.isFinite(req.meals) || req.meals < 1 || req.meals > 500) {
      return { ...base, ok: false, reason: 'Meals must be between 1 and 500.',
        summary: 'Offer ID: ' + base.offerId + ' | Rider: none | Rejections: meals must be between 1 and 500 | Expires: ' + expiresAt };
    }
    const effective = views.map((v) => ({ ...v, available: v.available && !v.assigned }));
    let result = null;
    for (const nowArg of [now, now.getTime(), now.toISOString()]) {
      try {
        const r = evaluateTransportOffer(clone(effective), clone(req), nowArg);
        if (isObj(r) && ('volunteerId' in r || 'firstName' in r)) { result = r; break; }
      } catch (e) { /* try next clock shape, then fallback */ }
    }
    let chosen = result ? this._resolve(views, result.volunteerId || result.firstName) : null;
    if (chosen && this._blockers(chosen, req.meals, req.needsInsulated).length) chosen = null;
    if (!chosen) {
      const eligible = views.filter((v) => this._blockers(v, req.meals, req.needsInsulated).length === 0)
        .sort((a, b) => ((a.etaMinutes ?? 999) - (b.etaMinutes ?? 999))
          || (a.capacityMeals - b.capacityMeals));
      chosen = eligible[0] || null;
    }
    const rejections = views
      .filter((v) => !chosen || v.volunteerId !== chosen.volunteerId)
      .map((v) => ({ volunteerId: v.volunteerId, firstName: v.firstName,
        reasons: this._blockers(v, req.meals, req.needsInsulated) }))
      .filter((r) => r.reasons.length);
    // Eligible non-chosen riders are alternatives, not rejections.
    const offer = { ...base,
      offerId: result && typeof result.offerId === 'string' && result.offerId ? result.offerId : base.offerId,
      ok: Boolean(chosen),
      volunteerId: chosen ? chosen.volunteerId : null,
      firstName: chosen ? chosen.firstName : null,
      vehicleType: chosen ? chosen.vehicleType : null,
      capacityMeals: chosen ? chosen.capacityMeals : null,
      insulatedBox: chosen ? chosen.insulatedBox : null,
      etaMinutes: chosen ? chosen.etaMinutes : null,
      rejections,
      expiresAt: result && typeof result.expiresAt === 'string' && result.expiresAt ? result.expiresAt : expiresAt };
    offer.expiresAtHuman = humanTime(offer.expiresAt);
    if (result && Array.isArray(result.candidates)) offer.candidates = result.candidates;
    offer.provenance = 'peer-evaluated';
    offer.summary = this._offerSummary(offer);
    if (!offer.ok) offer.reason = 'No eligible rider is available for ' + req.meals + ' meals'
      + (req.needsInsulated ? ' needing an insulated box' : '') + ' right now.';
    return offer;
  }
  checkAssignment(input = {}) {
    const state = this._load();
    const req = this._normaliseRequest(input);
    const views = this.volunteerViews(state);
    const view = this._resolve(views, isObj(input) ? (input.volunteerId || input.id || input.firstName) : null);
    const reasons = [];
    if (!view) reasons.push('Unknown volunteer: ' + String(isObj(input) ? (input.volunteerId || input.id || '') : '') + '.');
    if (!Number.isFinite(req.meals) || req.meals < 1 || req.meals > 500) reasons.push('Meals must be between 1 and 500.');
    if (view && req.meals >= 1) reasons.push(...this._blockers(view, req.meals, req.needsInsulated));
    if (reasons.length) return { ok: false, reason: reasons[0], reasons, version: state.version };
    return { ok: true, volunteerId: view.volunteerId, firstName: view.firstName,
      vehicleType: view.vehicleType, capacityMeals: view.capacityMeals,
      insulatedBox: view.insulatedBox, etaMinutes: view.etaMinutes,
      meals: req.meals, pickupArea: req.pickupArea, destinationAreas: req.destinationAreas,
      version: state.version,
      summary: 'Assign ' + view.firstName + ' (' + view.vehicleType + ', carries ' + view.capacityMeals
        + ' meals' + (view.insulatedBox ? ', insulated box' : '') + ') to collect ' + req.meals
        + ' meals from ' + (req.pickupArea || 'the pickup area')
        + (req.destinationAreas.length ? ' for ' + req.destinationAreas.join(', ') : '') + '.' };
  }
  assign(input = {}) {
    const state = this._load();
    const idempotencyKey = input && input.idempotencyKey ? String(input.idempotencyKey) : null;
    if (idempotencyKey) {
      const existing = state.assignments.find((a) => a.idempotencyKey === idempotencyKey);
      if (existing) {
        return { ok: true, duplicate: true, reference: existing.reference, code: existing.reference,
          volunteerId: existing.volunteerId, firstName: existing.firstName, meals: existing.meals,
          pickupArea: existing.pickupArea, destinationAreas: clone(existing.destinationAreas),
          status: existing.status, expiresAt: existing.expiresAt,
          expiresAtHuman: humanTime(existing.expiresAt), version: state.version,
          summary: existing.summary,
          note: 'Duplicate idempotency key: the original assignment was returned and the rider was not assigned twice.' };
      }
    }
    if (input && input.expectedVersion != null && Number(input.expectedVersion) !== state.version) {
      return { ok: false, reason: 'Stale state version: expected ' + input.expectedVersion
        + ' but current version is ' + state.version + '. Re-check before assigning.',
        reasons: ['Stale expectedVersion.'], version: state.version };
    }
    const check = this.checkAssignment(input);
    if (!check.ok) return check;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ASSIGNMENT_MINUTES * 60000).toISOString();
    const ref = reference('RIDE');
    // Any visitor name in the input is deliberately NOT stored or returned.
    const assignment = { reference: ref, volunteerId: check.volunteerId, firstName: check.firstName,
      meals: check.meals, pickupArea: check.pickupArea, destinationAreas: check.destinationAreas,
      offerId: input && input.offerId ? String(input.offerId) : null,
      idempotencyKey, status: 'assigned', createdAt: now.toISOString(), expiresAt,
      summary: 'Assignment ' + ref + ': ' + check.firstName + ' collects ' + check.meals
        + ' meals from ' + (check.pickupArea || 'the pickup area')
        + (check.destinationAreas.length ? ' for ' + check.destinationAreas.join(', ') : '')
        + '. Expires ' + expiresAt + ' (' + humanTime(expiresAt) + ').' };
    state.assignments.push(assignment);
    state.version += 1;
    this._save(state);
    return { ok: true, duplicate: false, reference: ref, code: ref,
      volunteerId: check.volunteerId, firstName: check.firstName, meals: check.meals,
      pickupArea: check.pickupArea, destinationAreas: clone(check.destinationAreas),
      status: 'assigned', expiresAt, expiresAtHuman: humanTime(expiresAt),
      version: state.version, summary: assignment.summary,
      note: 'Demo assignment held in per-browser state on this site origin.' };
  }
  updateAvailability(input = {}) {
    if (!isObj(input)) return { ok: false, reason: 'Availability update must be an object.' };
    const state = this._load();
    const views = this.volunteerViews(state);
    const updates = [];
    const collect = (key, available) => updates.push({ key, available: Boolean(available) });
    if (isObj(input.availability)) for (const [k, v] of Object.entries(input.availability)) collect(k, v);
    if (input.volunteerId != null || input.id != null || input.firstName != null) {
      collect(input.volunteerId || input.id || input.firstName, input.available);
    }
    if (!updates.length) return { ok: false, reason: 'No volunteer availability was supplied.' };
    const resolved = [];
    for (const u of updates) {
      const view = this._resolve(views, u.key);
      if (!view) return { ok: false, reason: 'Unknown volunteer: ' + String(u.key) + '.' };
      resolved.push({ volunteerId: view.volunteerId, firstName: view.firstName, available: u.available });
    }
    for (const r of resolved) state.availabilityOverrides[r.volunteerId] = r.available;
    state.version += 1;
    this._save(state);
    return { ok: true, changed: true, updates: resolved, version: state.version,
      summary: resolved.map((r) => r.firstName + ' is now ' + (r.available ? 'available.' : 'unavailable.')).join(' '),
      state: this.getPublicState() };
  }
  reset() {
    this._removeRaw();
    this._save(this._seed());
    return { ok: true, summary: 'Demo state reset to the published SwiftSeva roster.',
      state: this.getPublicState() };
  }
}
export function createTransportStore(volunteers, storageKey) {
  return new TransportStore(volunteers, storageKey);
}
export const store = new TransportStore();
export default store;
