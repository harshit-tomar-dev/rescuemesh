// RescueMesh main site — page logic + App.page (the same methods the buttons
// call, and the surface site-actions.js wraps for the assistant).
// Deterministic safety/allocation lives in ./js/core.js; simulated data
// in ./js/demo-data.js (both copied in at packaging time from shared/).
// Private exact address / phone live ONLY in a separate variable + storage
// key: never in getState(), audit, plans, offers, or anything an agent reads.
import {
  evaluateBatchSafety, evaluateCapacityOffer, evaluateTransportOffer,
  allocatePlan, validateRecordedOffer, validateTransportOffer, makeId, auditEvent, formatTime,
} from './js/core.js';
import {
  DEMO_LABEL, PICKUP, NGO_ALPHA, NGO_BETA, VOLUNTEERS, BATCH_CATALOG,
  eveningHarvestBatches, PEERS,
} from './js/demo-data.js';
import { renderMap } from './js/map.js';
import { renderExplorer, fetchPeerManifest } from './js/explorer.js';

const STATE_KEY = 'rescuemesh-main-v1';
const PRIVATE_KEY = 'rescuemesh-main-private-v1';
const SIM_LABEL = 'Deterministic simulation — no peer agents were called. ' +
  'Add a key in AI model settings for live cross-site agent calls.';
const PEER_NOTE = 'Peer networks are fetched and run in the visitor\u2019s browser ' +
  'after consent, on the visitor\u2019s chosen LLM provider — they do not run on a RescueMesh server.';

/* ---------- storage with memory fallback ---------- */
const memoryStore = new Map();
const store = {
  get(key) {
    try { return globalThis.localStorage?.getItem(key) ?? memoryStore.get(key) ?? null; }
    catch { return memoryStore.get(key) ?? null; }
  },
  set(key, value) {
    memoryStore.set(key, value);
    try { globalThis.localStorage?.setItem(key, value); } catch { /* memory fallback */ }
  },
  remove(key) {
    memoryStore.delete(key);
    try { globalThis.localStorage?.removeItem(key); } catch { /* ignore */ }
  },
};

/* ---------- helpers ---------- */
const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
const asArray = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);
const str = (v, fallback = '') => (typeof v === 'string' && v.trim() ? v.trim() : fallback);
const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
function safeMakeId(prefix) {
  try { const id = makeId(prefix); if (id) return String(id); } catch { /* fall through */ }
  return `${prefix || 'id'}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
function fmtTime(iso) {
  if (!iso) return '—';
  try { const t = formatTime(iso); if (t) return String(t); } catch { /* fall through */ }
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso)
    : d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}
function reasonsOf(result) {
  if (!result || typeof result !== 'object') return [];
  return [...asArray(result.reasons), ...asArray(result.blockers),
    ...(result.reason ? [result.reason] : [])].map(String);
}
function verdictOk(v) {
  if (!v || typeof v !== 'object') return false;
  if (typeof v.ok === 'boolean') return v.ok;
  if (typeof v.passed === 'boolean') return v.passed;
  if (typeof v.safe === 'boolean') return v.safe;
  if (typeof v.eligible === 'boolean') return v.eligible;
  return reasonsOf(v).length === 0;
}
function batchIdOf(b) { return String(b?.batchId ?? b?.id ?? ''); }
function ngoLabel(ngoId) {
  const id = String(ngoId || '');
  if (id === String(NGO_ALPHA?.id) || /alpha|seva/i.test(id)) return `${NGO_ALPHA?.name || 'Seva Kitchen'} — NGO Alpha`;
  if (id === String(NGO_BETA?.id) || /beta|hope/i.test(id)) return `${NGO_BETA?.name || 'Hope Tiffin Trust'} — NGO Beta`;
  return id || 'Unknown kitchen';
}
function isBetaId(id) { return String(id) === String(NGO_BETA?.id) || /beta|hope/i.test(String(id || '')); }
function isAlphaId(id) { return String(id) === String(NGO_ALPHA?.id) || /alpha|seva/i.test(String(id || '')); }
function peerByRole(re) {
  return (PEERS || []).find((p) => re.test(`${p.id} ${p.name} ${p.role}`)) || null;
}
function stripPrivate(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const out = Array.isArray(obj) ? [] : {};
  for (const [k, v] of Object.entries(obj)) {
    if (/exactAddress|phone|pickup_?code|private/i.test(k)) continue;
    out[k] = v && typeof v === 'object' ? stripPrivate(v) : v;
  }
  return out;
}

/**
 * Honest verdict on a peer-discovery fetch result (case H). A peer is only
 * "reachable" when the fetch succeeded AND the reply is a manifest object
 * naming at least one network. Unreachable, timed-out, HTTP-error and
 * malformed replies are all refusals: no offer is fabricated from them and
 * no state changes. Exported for logic-level tests.
 */
export function peerManifestVerdict(result) {
  if (!result || typeof result !== 'object') {
    return { ok: false, error: 'invalid reply (no result from the peer fetch)' };
  }
  if (result.ok !== true) {
    return { ok: false, error: str(result.error, 'unreachable') };
  }
  const manifest = result.manifest;
  const networks = Array.isArray(result.networks) ? result.networks : [];
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest) ||
      !networks.length || !networks.some((n) => n && typeof n === 'object' && str(n.name))) {
    return { ok: false, error: 'invalid reply (response was not a peer agent manifest)' };
  }
  return { ok: true, networkName: str(result.networkName, str(networks[0].name)),
    frontAgent: result.frontAgent || null };
}

/* ---------- state ---------- */
function freshState() {
  return {
    version: 1, planVersion: 0, status: 'idle',
    batches: [], offers: [], transportOffer: null, plan: null, previousPlan: null,
    audit: [], auditSeq: 0, reservationRefs: {}, assignmentRef: null,
    recovery: null, dispatch: null, delivery: null, unmetAcknowledged: false,
    countdown: { paused: false, pausedAt: null, accumulatedPauseMs: 0 },
    demoFlags: { betaWithdrawn: false, volunteerUnavailable: false, secondWindow: false },
    createdAt: new Date().toISOString(),
  };
}
let state = freshState();
try {
  const saved = JSON.parse(store.get(STATE_KEY) || 'null');
  if (saved && typeof saved === 'object' && Array.isArray(saved.batches)) {
    state = { ...freshState(), ...saved, countdown: { ...freshState().countdown, ...(saved.countdown || {}) } };
  }
} catch { state = freshState(); }

// Private details + pickup code: separate variables, never in `state`.
let privateDetails = { exactAddress: '', phone: '' };
try {
  const p = JSON.parse(store.get(PRIVATE_KEY) || 'null');
  if (p && typeof p === 'object') {
    privateDetails = { exactAddress: str(p.exactAddress), phone: str(p.phone) };
  }
} catch { /* keep empty */ }
let privatePickupCode = null;      // shown on this page only, after dispatch
let privateDispatchKey = null;     // for idempotent repeat in this session

function save() { store.set(STATE_KEY, JSON.stringify(stripPrivate(state))); }
function effectiveNow() {
  const now = Date.now();
  const c = state.countdown;
  const pausedMs = c.accumulatedPauseMs + (c.paused && c.pausedAt ? now - c.pausedAt : 0);
  return new Date(now - pausedMs);
}
function audit(type, summary, refs = {}, actor = 'engine') {
  const event = stripPrivate({ ...auditEvent(state.auditSeq + 1, actor, type, summary), refs });
  state.auditSeq = event.seq;
  state.audit = [...state.audit, event].slice(-200);
  return event;
}
function bump() { state.version += 1; save(); renderAll(); return state.version; }
function refusal(reason, reasons, extra = {}) {
  return { ok: false, reason, reasons: reasons?.length ? reasons : [reason], version: state.version, status: state.status, ...extra };
}

/* ---------- domain adapters over shared core ---------- */
function normalizeBatch(raw, index) {
  const id = str(raw?.batchId) || str(raw?.id) || `B${index + 1}`;
  return stripPrivate({
    id, batchId: id,
    foodName: str(raw?.foodName, str(raw?.name, `Batch ${id}`)),
    quantityMeals: Math.round(num(raw?.quantityMeals ?? raw?.quantity ?? raw?.meals)),
    allergens: asArray(raw?.allergens).map(String),
    vegetarian: raw?.vegetarian !== false,
    vegan: raw?.vegan === true,
    category: str(raw?.category, 'cooked-meals'),
    preparedAt: raw?.preparedAt || null,
    collectionDeadline: raw?.collectionDeadline || null,
    verifiedSafeUseDeadline: raw?.verifiedSafeUseDeadline || null,
    packagingSealed: raw?.packagingSealed === true || raw?.packaging?.sealed === true,
    packaging: raw?.packaging && typeof raw.packaging === 'object'
      ? clone(raw.packaging) : { sealed: raw?.packagingSealed === true },
    safetyVerification: raw?.safetyVerification && typeof raw.safetyVerification === 'object'
      ? clone(raw.safetyVerification) : { status: 'unknown', basis: 'Not declared.' },
    ingredients: asArray(raw?.ingredients).map(String),
    storage: raw?.storage && typeof raw.storage === 'object' ? clone(raw.storage) : {
      required: str(raw?.storageRequired, 'hot-holding'), history: [], temperatureRecords: [],
    },
    storageRequired: (() => { const v = str(raw?.storageRequired, str(raw?.storage?.required, 'hot-holding'));
      return v === 'hot-held' ? 'hot-holding' : v; })(),
    pickupArea: str(raw?.pickupArea, str(PICKUP?.area, 'Indiranagar')),
    demo: true,
  });
}
function safetyVerdicts(batches = state.batches, now = effectiveNow()) {
  return batches.map((batch) => {
    let verdict;
    try { verdict = evaluateBatchSafety(clone(batch), now); }
    catch (err) { verdict = { ok: false, reasons: [`Safety check failed: ${err.message}`] }; }
    if (!verdict || typeof verdict !== 'object') verdict = { ok: false, reasons: ['Safety check returned no verdict.'] };
    return { ...stripPrivate(verdict), batchId: batchIdOf(batch), foodName: batch.foodName,
      ok: verdictOk(verdict), reasons: reasonsOf(verdict) };
  });
}
function totalMeals() { return state.batches.reduce((s, b) => s + num(b.quantityMeals), 0); }
function earliest(field) {
  const times = state.batches.map((b) => b[field]).filter(Boolean).sort();
  return times[0] || null;
}
function offerRequest(includeSecondWindow) {
  return {
    batches: state.batches.map((b) => ({
      batchId: batchIdOf(b), quantity: b.quantityMeals, quantityMeals: b.quantityMeals,
      allergens: b.allergens, vegetarian: b.vegetarian, vegan: b.vegan, category: b.category,
      collectionDeadline: b.collectionDeadline, verifiedSafeUseDeadline: b.verifiedSafeUseDeadline,
      storageRequired: b.storageRequired,
    })),
    pickupArea: state.batches[0]?.pickupArea || PICKUP?.area || 'Indiranagar',
    collectionDeadline: earliest('collectionDeadline'),
    verifiedSafeUseDeadline: earliest('verifiedSafeUseDeadline'),
    totalMeals: totalMeals(), quantityMeals: totalMeals(),
    requiresInsulation: true, insulatedRequired: true,
    destinations: [NGO_ALPHA?.area || NGO_ALPHA?.location?.area, NGO_BETA?.area || NGO_BETA?.location?.area].filter(Boolean),
    includeSecondWindow: includeSecondWindow === true,
  };
}
function normalizeOffer(raw, fallbackNgoId, provenance) {
  if (!raw || typeof raw !== 'object') return null;
  const offer = stripPrivate(clone(raw.offer && typeof raw.offer === 'object' ? raw.offer : raw));
  offer.offerId = str(offer.offerId, str(offer.id, safeMakeId('offer')));
  offer.ngoId = str(offer.ngoId, fallbackNgoId || '');
  offer.lines = asArray(offer.lines).map((l) => ({
    batchId: String(l.batchId ?? l.id ?? ''), quantity: Math.round(num(l.quantity ?? l.quantityMeals)),
    ...(l.window ? { window: l.window } : {}), ...(l.windowId ? { windowId: l.windowId } : {}),
  })).filter((l) => l.batchId && l.quantity > 0);
  offer.rejections = asArray(offer.rejections).map((r) => ({
    batchId: String(r.batchId ?? r.id ?? ''), reasons: reasonsOf(r).length ? reasonsOf(r) : asArray(r.reasons).map(String),
  }));
  offer.provenance = provenance || offer.provenance || 'agent-reported';
  offer.verified = false;
  offer.provenanceLabel = offer.provenance === 'simulated'
    ? SIM_LABEL : 'Agent-reported — unverified until a reservation confirms it.';
  offer.status = offer.status || 'offered';
  offer.demo = true;
  if (state.reservationRefs[offer.ngoId]) offer.reservationRef = state.reservationRefs[offer.ngoId];
  return offer;
}
function normalizeTransport(raw, provenance) {
  if (!raw || typeof raw !== 'object') return null;
  const t = stripPrivate(clone(raw.offer && typeof raw.offer === 'object' ? raw.offer : raw));
  const volunteer = t.volunteer && typeof t.volunteer === 'object' ? t.volunteer : null;
  t.offerId = str(t.offerId, str(t.id, safeMakeId('transport')));
  t.volunteerId = str(t.volunteerId, str(volunteer?.id, str(t.riderId)));
  t.volunteerName = str(t.volunteerName, str(volunteer?.firstName, str(volunteer?.name,
    str((VOLUNTEERS || []).find((v) => String(v.id) === t.volunteerId)?.firstName))));
  t.lines = asArray(t.lines);
  t.rejections = asArray(t.rejections).map((r) => ({
    subjectId: String(r.subjectId ?? r.volunteerId ?? r.id ?? ''),
    volunteerName: str(r.volunteerName, str(r.name)),
    reasons: reasonsOf(r),
  }));
  t.provenance = provenance || t.provenance || 'agent-reported';
  t.verified = false;
  t.provenanceLabel = t.provenance === 'simulated' ? SIM_LABEL
    : 'Agent-reported — unverified until an assignment confirms it.';
  t.status = t.status || (t.volunteerId ? 'offered' : 'none');
  t.demo = true;
  if (state.assignmentRef) t.assignmentRef = state.assignmentRef;
  return t;
}
function planDiff(prev, next) {
  if (!prev) return ['First plan for this operation.'];
  const key = (l) => `${l.batchId}→${l.ngoId}`;
  const before = new Map((prev.lines || []).map((l) => [key(l), l.quantity]));
  const after = new Map((next.lines || []).map((l) => [key(l), l.quantity]));
  const diff = [];
  for (const [k, q] of after) {
    if (!before.has(k)) diff.push(`Added: ${q} meals on ${k.replace('→', ' to ')} (${ngoLabel(k.split('→')[1])}).`);
    else if (before.get(k) !== q) diff.push(`Changed: ${k.replace('→', ' to ')} ${before.get(k)} → ${q} meals.`);
  }
  for (const [k, q] of before) if (!after.has(k)) {
    diff.push(`Removed: ${q} meals on ${k.replace('→', ' to ')} (${ngoLabel(k.split('→')[1])}).`);
  }
  const prevVol = prev.transport?.volunteerName || prev.transport?.volunteerId;
  const nextVol = next.transport?.volunteerName || next.transport?.volunteerId;
  if (prevVol !== nextVol) diff.push(`Transport changed: ${prevVol || 'none'} → ${nextVol || 'none'}.`);
  return diff.length ? diff : ['No allocation changes from the previous plan.'];
}

/* ---------- App.page ---------- */
const page = {
  getState() {
    const safety = safetyVerdicts();
    return stripPrivate({
      demo: true, demoLabel: DEMO_LABEL, today: new Date().toISOString().slice(0, 10),
      version: state.version, planVersion: state.planVersion, status: state.status,
      batches: clone(state.batches), totalMeals: totalMeals(), kitchenCoverage: kitchenCoverage(), safety,
      offers: clone(state.offers), transportOffer: clone(state.transportOffer),
      plan: clone(state.plan), recovery: clone(state.recovery),
      reservationRefs: clone(state.reservationRefs), assignmentRef: state.assignmentRef,
      unmetAcknowledged: state.unmetAcknowledged,
      audit: clone(state.audit.slice(-30)),
      peers: (PEERS || []).map((p) => ({ id: p.id, name: p.name, role: p.role,
        networkName: p.networkName, networkUrl: p.networkUrl, pageUrl: p.pageUrl })),
      countdown: {
        collectionDeadline: earliest('collectionDeadline'),
        verifiedSafeUseDeadline: earliest('verifiedSafeUseDeadline'),
        paused: state.countdown.paused,
        note: 'Collection deadline is the latest pickup time; verified safe-use deadline is ' +
          'separate and safety is never inferred from a countdown alone.',
      },
      links: { command: 'command.html', restaurant: 'restaurant.html', network: 'network.html', home: 'index.html' },
      note: PEER_NOTE + ' All organisations, people and quantities are simulated data; ' +
        'no real donation, delivery or GPS tracking exists here.',
    });
  },

  createListing(input = {}) {
    let rawBatches = null;
    if (input?.preset === 'evening-harvest') {
      try { rawBatches = eveningHarvestBatches(effectiveNow()); }
      catch (err) { return refusal(`Sample preset unavailable: ${err.message}`); }
    } else if (Array.isArray(input?.batches)) rawBatches = input.batches;
    if (!rawBatches?.length) {
      return refusal('No batches supplied. Provide batches[] or preset "evening-harvest".');
    }
    if (rawBatches.length > 20) return refusal('Too many batches: at most 20 per listing.');

    const problems = [];
    const batches = rawBatches.map((raw, i) => {
      const b = normalizeBatch(raw, i);
      if (!b.foodName) problems.push(`Batch ${b.batchId}: food name is required.`);
      if (!(b.quantityMeals >= 1 && b.quantityMeals <= 10000)) {
        problems.push(`Batch ${b.batchId}: quantityMeals must be between 1 and 10000.`);
      }
      for (const field of ['preparedAt', 'collectionDeadline', 'verifiedSafeUseDeadline']) {
        if (b[field] && Number.isNaN(new Date(b[field]).getTime())) {
          problems.push(`Batch ${b.batchId}: ${field} is not a valid date/time.`);
        }
      }
      if (input?.pickupArea) b.pickupArea = str(input.pickupArea, b.pickupArea);
      return b;
    });
    const seen = new Set();
    for (const b of batches) {
      if (seen.has(b.batchId)) problems.push(`Duplicate batchId "${b.batchId}".`);
      seen.add(b.batchId);
    }

    // Keep the draft visible even when refused; a new listing invalidates
    // offers/plan/dispatch state built on the old one.
    state.batches = batches;
    state.offers = []; state.transportOffer = null;
    state.previousPlan = state.plan; state.plan = null;
    state.reservationRefs = {}; state.assignmentRef = null;
    state.recovery = null; state.dispatch = null; state.delivery = null;
    state.unmetAcknowledged = false;
    privatePickupCode = null; privateDispatchKey = null;

    const safety = safetyVerdicts(batches);
    const safetyReasons = safety.flatMap((v) => v.reasons.map((r) => `${v.batchId}: ${r}`));
    const allReasons = [...problems, ...safetyReasons];
    if (allReasons.length) {
      state.status = 'safety-refused';
      audit('listing-refused',
        `Listing kept as a refused draft (${totalMeals()} meals): ${allReasons[0]}`,
        { batches: batches.map(batchIdOf) }, 'visitor');
      bump();
      return refusal('Safety gate refused this listing. It is kept as a visible draft; ' +
        'matching and dispatch stay blocked until every batch passes.',
        allReasons, { batches: clone(batches), safety, demo: true, demoLabel: DEMO_LABEL });
    }
    state.status = 'listing-ready';
    audit('listing-created',
      `Listing created: ${batches.length} batch(es), ${totalMeals()} meals, pickup area ` +
      `${batches[0].pickupArea}. Safety gate passed for every batch.`,
      { batches: batches.map(batchIdOf) }, 'visitor');
    bump();
    return { ok: true, version: state.version, status: state.status, demo: true,
      demoLabel: DEMO_LABEL, batches: clone(batches), safety, totalMeals: totalMeals() };
  },

  evaluateSafety(input) {
    const batches = Array.isArray(input?.batches) && input.batches.length
      ? input.batches.map((b, i) => normalizeBatch(b, i)) : state.batches;
    if (!batches.length) return refusal('No batches to evaluate yet. Create a listing first.');
    const safety = safetyVerdicts(batches);
    const reasons = safety.flatMap((v) => v.reasons.map((r) => `${v.batchId}: ${r}`));
    return { ok: reasons.length === 0, safety, verdicts: safety, reasons,
      version: state.version, demo: true, demoLabel: DEMO_LABEL,
      note: 'Collection deadline and verified safe-use deadline are separate; ' +
        'safety is never inferred from a countdown alone.' };
  },

  recordPeerOffer(input = {}) {
    if (!state.batches.length) return refusal('Create a listing before recording peer offers.');
    const safety = safetyVerdicts();
    if (safety.some((v) => !v.ok)) {
      return refusal('Safety gate is refusing the current listing, so offers cannot be recorded.',
        safety.flatMap((v) => v.reasons));
    }
    let validated;
    try { validated = validateRecordedOffer(clone(input), clone(state.batches), effectiveNow()); }
    catch (err) { return refusal(`Offer validation failed: ${err.message}`); }
    if (validated && validated.ok === false) {
      return refusal(str(validated.reason, 'The recorded offer did not validate.'), reasonsOf(validated));
    }
    const isTransport = input?.kind === 'transport' || validated?.kind === 'transport' ||
      Boolean(input?.volunteerId || validated?.volunteerId || validated?.offer?.volunteerId);
    if (isTransport) {
      const t = normalizeTransport(validated?.offer || validated || input, input?.provenance);
      if (!t?.volunteerId) return refusal('Transport offer has no volunteerId.');
      if (state.transportOffer?.offerId === t.offerId) {
        return { ok: true, duplicate: true, transportOffer: clone(state.transportOffer), version: state.version };
      }
      state.transportOffer = t;
      audit('transport-offer-recorded',
        `Transport offer recorded (${t.provenance}): ${t.volunteerName || t.volunteerId}. ${t.provenanceLabel}`,
        { offerId: t.offerId, volunteerId: t.volunteerId }, 'agent');
      if (state.status === 'listing-ready') state.status = 'offers-recorded';
      bump();
      return { ok: true, transportOffer: clone(t), version: state.version, status: state.status };
    }
    const offer = normalizeOffer(validated?.offer || validated || input,
      input?.ngoId, input?.provenance);
    if (!offer?.ngoId) return refusal('Offer has no ngoId.');
    const existing = state.offers.find((o) => o.offerId === offer.offerId);
    if (existing) {
      const sameLines = JSON.stringify(existing.lines) === JSON.stringify(offer.lines);
      if (existing.ngoId !== offer.ngoId || !sameLines) {
        return refusal(`Duplicate offerId "${offer.offerId}" with different contents: ` +
          'refusing to overwrite the recorded offer.');
      }
      return { ok: true, duplicate: true, offer: clone(existing), version: state.version,
        note: 'Duplicate offerId: idempotent no-op, existing record returned.' };
    }
    state.offers = [...state.offers.filter((o) => o.ngoId !== offer.ngoId), offer];
    audit('offer-recorded',
      `Offer recorded (${offer.provenance}) from ${ngoLabel(offer.ngoId)}: ` +
      `${offer.lines.reduce((s, l) => s + l.quantity, 0)} meals across ${offer.lines.length} batch line(s). ` +
      offer.provenanceLabel,
      { offerId: offer.offerId, ngoId: offer.ngoId }, 'agent');
    if (state.status === 'listing-ready') state.status = 'offers-recorded';
    bump();
    return { ok: true, offer: clone(offer), version: state.version, status: state.status };
  },

  recordTransportOffer(input = {}) {
    if (!state.batches.length) return refusal('Create a listing before recording a rider offer.');
    const checked = validateTransportOffer(input, clone(state.batches), effectiveNow());
    if (!checked.ok) return refusal(checked.reason, checked.reasons);
    if (state.transportOffer?.offerId === checked.offer.offerId) {
      if (state.transportOffer.volunteerId !== checked.offer.volunteerId) {
        return refusal(`Duplicate transport offerId "${checked.offer.offerId}" for a different ` +
          'rider: refusing to overwrite the recorded offer.');
      }
      return { ok: true, duplicate: true, transportOffer: clone(state.transportOffer),
        version: state.version,
        note: 'Duplicate offerId: idempotent no-op, existing record returned.' };
    }
    state.transportOffer = normalizeTransport(checked.offer, 'agent-reported');
    state.assignmentRef = null;
    delete state.transportOffer.assignmentRef;
    audit('transport-offer-recorded',
      `Transport offer recorded (agent-reported, unconfirmed): ${state.transportOffer.volunteerName}.`,
      { offerId: state.transportOffer.offerId }, 'agent');
    if (state.status === 'listing-ready') state.status = 'offers-recorded';
    bump();
    return { ok: true, transportOffer: clone(state.transportOffer), version: state.version, status: state.status };
  },

  createRescuePlan() {
    if (!state.batches.length) return refusal('No listing yet. Create one before planning.');
    const safety = safetyVerdicts();
    if (safety.some((v) => !v.ok)) {
      return refusal('Safety gate refuses at least one batch; no plan can be created.',
        safety.flatMap((v) => v.reasons.map((r) => `${v.batchId}: ${r}`)));
    }
    // No peer has been evaluated yet: there is nothing honest to plan from.
    // But once offers exist — even if every kitchen rejected, withdrew, or
    // expired — the outcome is a labelled partial / no-allocation plan with
    // unmet meals and reasons (cases B/K), never a silent refusal that hides
    // the shortfall and never a claim of full allocation.
    if (!state.offers.length && !state.transportOffer) {
      return refusal('No offers recorded yet. Ask the peer kitchens first, ' +
        'or run the labelled simulation.');
    }
    const offers = state.offers;
    let result;
    try {
      result = allocatePlan({ batches: clone(state.batches), offers: clone(offers),
        transportOffer: clone(state.transportOffer), now: effectiveNow() });
    } catch (err) { return refusal(`Allocation failed: ${err.message}`); }
    if (!result || typeof result !== 'object' || !Array.isArray(result.lines)) {
      return refusal(str(result?.reason, 'Allocation produced no plan.'), reasonsOf(result));
    }
    const lines = asArray(result.lines).map((l) => ({
      batchId: String(l.batchId ?? ''), ngoId: String(l.ngoId ?? ''),
      quantity: Math.round(num(l.quantity ?? l.quantityMeals)),
      offerId: str(l.offerId, str(offers.find((o) => o.ngoId === String(l.ngoId))?.offerId)),
      ...(l.windowId ? { windowId: String(l.windowId) } : {}),
      ...(l.windowLabel ? { windowLabel: String(l.windowLabel) } : {}),
      ...(state.reservationRefs[String(l.ngoId)]
        ? { reservationRef: state.reservationRefs[String(l.ngoId)] } : {}),
    })).filter((l) => l.batchId && l.ngoId && l.quantity > 0);
    const totalAllocated = lines.reduce((s, l) => s + l.quantity, 0);
    // Unmet reasons: allocation verdict plus each kitchen's own rejection
    // reasons for that batch, so capacity/milk/withdrawal causes are visible.
    const unmet = asArray(result.unmet).map((u) => {
      const batchId = String(u.batchId ?? '');
      const rejectionReasons = offers.flatMap((o) => asArray(o.rejections)
        .filter((r) => String(r.batchId) === batchId)
        .flatMap((r) => reasonsOf(r).map((reason) => `${ngoLabel(o.ngoId)}: ${reason}`)));
      if (!offers.length) {
        rejectionReasons.push('No kitchen offer was recorded, so no alternative covers these meals.');
      }
      return {
        batchId, quantity: Math.round(num(u.quantity ?? u.quantityMeals)),
        reasons: [...new Set([...reasonsOf(u), ...rejectionReasons])],
      };
    }).filter((u) => u.quantity > 0);
    const unmetQuantity = unmet.reduce((s, u) => s + u.quantity, 0);
    // Transport only counts when allocation judged it usable (eligible,
    // unexpired, enough capacity). An unusable rider is not dressed up as
    // assigned transport; the plan is partial and dispatch stays blocked.
    const transportRaw = result.transport && typeof result.transport === 'object'
      ? result.transport : null;
    const transport = transportRaw?.volunteerId ? {
      volunteerId: str(transportRaw.volunteerId),
      volunteerName: str(transportRaw.volunteerName, str(transportRaw.firstName)),
      offerId: str(transportRaw.offerId), legs: asArray(transportRaw.legs),
      ...(state.assignmentRef ? { assignmentRef: state.assignmentRef } : {}),
    } : null;
    const allocationReasons = reasonsOf(result);
    const partial = totalAllocated < totalMeals() || !transport;
    const planLabel = totalAllocated === 0
      ? `No allocation: 0 of ${totalMeals()} meals allocated, ${unmetQuantity} unmet. ` +
        'No alternative was found; this plan cannot be dispatched.'
      : partial
        ? `Partial plan: ${totalAllocated} of ${totalMeals()} meals allocated, ` +
          `${unmetQuantity} unmet${transport ? '' : ', and no usable transport yet'}. ` +
          'This is not a full allocation.'
        : `Full plan: ${totalAllocated} of ${totalMeals()} meals allocated, nothing unmet.`;
    const prev = state.plan || state.previousPlan;
    state.planVersion += 1;
    const plan = stripPrivate({
      version: state.planVersion, supersedes: prev?.version ?? null,
      status: 'awaiting-approval', lines, unmet, unmetQuantity, totalAllocated,
      totalMeals: totalMeals(), partial, complete: !partial, label: planLabel,
      reasons: allocationReasons, scores: clone(asArray(result.scores)),
      transport, createdAt: new Date().toISOString(), demo: true, demoLabel: DEMO_LABEL,
    });
    plan.diff = planDiff(prev, plan);
    state.previousPlan = prev || null;
    state.plan = plan;
    state.status = 'awaiting-approval';
    state.unmetAcknowledged = false;
    audit('plan-created',
      `Plan v${plan.version} created: ${planLabel}` +
      (transport?.volunteerId ? ` Transport ${transport.volunteerName || transport.volunteerId}.` : '') +
      ' Awaiting human approval; nothing is dispatched by creating a plan.',
      { planVersion: plan.version, supersedes: plan.supersedes, partial, unmetQuantity });
    bump();
    return { ok: true, plan: clone(plan), partial, complete: !partial,
      totalAllocated, totalMeals: plan.totalMeals, unmet: clone(unmet), unmetQuantity,
      reasons: allocationReasons, label: planLabel,
      note: partial
        ? 'Partial/no-allocation plan created for human review. Approving it requires ' +
          'explicitly acknowledging the unmet meals, and dispatch would move only the ' +
          'allocated portion. Rejecting it leaves state unchanged and dispatches nothing.'
        : 'Full plan created for human review. Nothing is dispatched until approval.',
      version: state.version, status: state.status };
  },

  triggerRecovery(input = {}) {
    const event = input?.event;
    if (!['beta-withdrawn', 'volunteer-unavailable'].includes(event)) {
      return refusal('event must be "beta-withdrawn" or "volunteer-unavailable".');
    }
    if (state.status === 'dispatched' || state.status === 'completed') {
      return refusal('This operation is already dispatched; recovery replanning no longer applies.');
    }
    const simulated = input?.simulated === true;
    let invalidatedOfferIds = [], unmet = [], explanation = '';
    if (event === 'beta-withdrawn') {
      const offer = state.offers.find((o) => isBetaId(o.ngoId) && o.status !== 'invalidated');
      const planLines = (state.plan?.lines || []).filter((l) => isBetaId(l.ngoId));
      if (!offer && !planLines.length) {
        return refusal('No active NGO Beta offer or plan lines to invalidate.');
      }
      if (offer) { offer.status = 'invalidated'; invalidatedOfferIds = [offer.offerId]; }
      delete state.reservationRefs[offer?.ngoId || NGO_BETA?.id];
      for (const k of Object.keys(state.reservationRefs)) if (isBetaId(k)) delete state.reservationRefs[k];
      const source = planLines.length ? planLines : (offer?.lines || []);
      unmet = source.map((l) => ({ batchId: l.batchId, quantity: l.quantity,
        reasons: ['NGO Beta withdrew; this allocation is no longer committed.'] }));
      explanation = 'NGO Beta (Hope Tiffin Trust) withdrew' +
        (simulated ? ' (simulated on this page — no peer site was changed)' :
          ' (reported after re-asking the peer)') +
        `. ${unmet.reduce((s, u) => s + u.quantity, 0)} meals are unmet until a new plan is approved. ` +
        'The previous plan must not be dispatched.';
      state.demoFlags.betaWithdrawn = true;
    } else {
      const t = state.transportOffer;
      if (!t?.volunteerId || t.status === 'invalidated') {
        return refusal('No active transport offer to invalidate.');
      }
      invalidatedOfferIds = [t.offerId];
      unmet = [{ batchId: '', quantity: state.plan?.totalAllocated || totalMeals(),
        reasons: [`Volunteer ${t.volunteerName || t.volunteerId} is unavailable; transport is unmet.`] }];
      explanation = `Volunteer ${t.volunteerName || t.volunteerId} became unavailable` +
        (simulated ? ' (simulated on this page — no peer site was changed)' :
          ' (reported after re-asking SwiftSeva Riders)') +
        '. A backup rider or an honest "no eligible transport" state is needed before dispatch.';
      t.status = 'invalidated';
      state.assignmentRef = null;
      state.demoFlags.volunteerUnavailable = true;
    }
    const recovery = {
      event, simulated, at: new Date().toISOString(), invalidatedOfferIds, unmet,
      unmetQuantity: unmet.reduce((s, u) => s + u.quantity, 0),
      planVersionBefore: state.plan?.version ?? null, explanation,
      diff: [`Invalidated: ${invalidatedOfferIds.join(', ') || 'plan lines'}.`,
        `Unmet now: ${unmet.reduce((s, u) => s + u.quantity, 0)} meals.`,
        'Dispatch blocked until a new plan is created and approved.'],
      demo: true, demoLabel: DEMO_LABEL,
    };
    state.recovery = recovery;
    if (state.plan) { state.previousPlan = state.plan; state.plan = { ...state.plan, status: 'recovery-needed' }; }
    state.status = 'recovery-needed';
    audit('recovery-triggered', explanation,
      { event, simulated, invalidatedOfferIds, unmetQuantity: recovery.unmetQuantity },
      simulated ? 'visitor' : 'peer');
    bump();
    return { ok: true, status: state.status, recovery: clone(recovery), unmet: clone(unmet),
      explanation, version: state.version,
      note: 'Recovery does not dispatch anything. Recalculate, then approve the new plan.' };
  },

  checkDispatch(input = {}) {
    const checks = [];
    const add = (label, ok, detail) => checks.push({ label, ok: ok === true, detail });
    const now = effectiveNow();
    const safety = state.batches.length ? safetyVerdicts(state.batches, now) : [];
    add('Listing present', state.batches.length > 0,
      state.batches.length ? `${totalMeals()} meals in ${state.batches.length} batch(es).` : 'No listing yet.');
    add('Safety gate passes now', safety.length > 0 && safety.every((v) => v.ok),
      safety.flatMap((v) => v.reasons.map((r) => `${v.batchId}: ${r}`)).join(' ') ||
      'Every batch passes at the current time.');
    const plan = state.plan;
    add('Current plan awaiting approval',
      Boolean(plan) && plan.status === 'awaiting-approval' && state.status === 'awaiting-approval',
      plan ? `Plan v${plan.version}, status ${plan.status}; operation ${state.status}.`
        : 'No plan has been created.');
    const staleOffers = (plan?.lines || []).filter((l) => {
      const o = state.offers.find((x) => x.offerId === l.offerId) ||
        state.offers.find((x) => x.ngoId === l.ngoId);
      return !o || o.status === 'invalidated' || o.status === 'expired' ||
        (o.expiresAt && new Date(o.expiresAt).getTime() <= now.getTime());
    });
    add('Offers still valid', Boolean(plan) && staleOffers.length === 0,
      staleOffers.length ? 'An offer behind this plan was invalidated or has expired; recalculate.'
        : 'No invalidated or expired offers behind this plan.');
    const unmetQty = (plan?.unmet || []).reduce((s, u) => s + u.quantity, 0);
    const ack = input?.acknowledgeUnmet === true || state.unmetAcknowledged;
    const partial = Boolean(plan) && (plan.partial === true ||
      plan.totalAllocated < plan.totalMeals || !plan.transport?.volunteerId);
    add('Allocated portion is dispatchable',
      Boolean(plan) && plan.totalAllocated > 0 && (plan.lines || []).length > 0,
      plan ? (plan.totalAllocated > 0
        ? `${plan.totalAllocated} allocated meal(s) would move; unmet meals would not.`
        : 'No meals are allocated, so there is nothing to dispatch.')
        : 'No plan.');
    add('All meals allocated, or unmet explicitly acknowledged',
      Boolean(plan) && (plan.totalAllocated >= plan.totalMeals || (unmetQty > 0 && ack)),
      plan ? `${plan.totalAllocated}/${plan.totalMeals} allocated, ${unmetQty} unmet` +
        (unmetQty && ack ? ' (acknowledged).' : unmetQty ? ' (not acknowledged).' : '.') : 'No plan.');
    const transport = plan?.transport;
    add('Transport assigned in plan', Boolean(transport?.volunteerId),
      transport?.volunteerId ? `${transport.volunteerName || transport.volunteerId} (simulation volunteer).`
        : 'No eligible transport in this plan.');
    const ngoIds = [...new Set((plan?.lines || []).map((l) => l.ngoId))];
    const missingRefs = ngoIds.filter((id) => !state.reservationRefs[id]);
    const refsOk = missingRefs.length === 0 && Boolean(state.assignmentRef);
    const simulated = [...state.offers.filter((o) => (plan?.lines || []).some((l) => l.offerId === o.offerId)),
      state.transportOffer].every((o) => o?.provenance === 'simulated');
    const demoOverride = input?.demoOverride === true && simulated;
    add('Reservation + assignment references, or labelled simulation override',
      refsOk || demoOverride,
      refsOk ? 'All kitchens and transport hold references.'
        : demoOverride ? 'Demo override: dispatching a simulation without peer reservation references.'
          : `Missing reference(s): ${[...missingRefs.map(ngoLabel),
              ...(state.assignmentRef ? [] : ['transport assignment'])].join(', ')}. ` +
            'Confirm on each peer site, or explicitly choose the labelled simulation override.');
    const deadline = earliest('collectionDeadline');
    add('Collection deadline still ahead', Boolean(deadline) && new Date(deadline) > now,
      deadline ? `Collect by ${fmtTime(deadline)}.` : 'No collection deadline set.');

    const failed = checks.filter((c) => !c.ok);
    const destinations = [...new Set((plan?.lines || []).map((l) => ngoLabel(l.ngoId)))];
    const summary = [
      `Simulated data. Simulated operation — no real food moves.`,
      ...(plan ? [partial
        ? `PARTIAL PLAN: only ${plan.totalAllocated} of ${plan.totalMeals} meals are allocated` +
          `${unmetQty ? `; ${unmetQty} meals are unmet and will NOT be dispatched or delivered by this plan` : ''}. ` +
          'Approving dispatches the allocated portion only.'
        : `Full plan: ${plan.totalAllocated} of ${plan.totalMeals} meals allocated.`] : []),
      ...(plan?.lines || []).map((l) => {
        const batch = state.batches.find((b) => batchIdOf(b) === l.batchId);
        return `${l.quantity} meals (${l.batchId}${batch ? `, ${batch.foodName}` : ''}) → ${ngoLabel(l.ngoId)}` +
          (state.reservationRefs[l.ngoId] ? ` · reservation ${state.reservationRefs[l.ngoId]}` : '');
      }),
      transport?.volunteerId
        ? `Transport: ${transport.volunteerName || transport.volunteerId}` +
          (state.assignmentRef ? ` · assignment ${state.assignmentRef}` : '') : 'Transport: none',
      `Pickup area: ${state.batches[0]?.pickupArea || PICKUP?.area || '—'} (exact address stays on this page).`,
      `Collect by ${fmtTime(deadline)}; verified safe-use until ${fmtTime(earliest('verifiedSafeUseDeadline'))}.`,
      ...(unmetQty ? [`Unmet: ${unmetQty} meals${ack ? ' (explicitly acknowledged)' : ''}.`] : []),
      ...(demoOverride && !refsOk ? ['DEMO OVERRIDE: no peer reservation references — simulation only.'] : []),
      'Confirming dispatch is irreversible for this simulation operation.',
    ];
    return {
      ok: failed.length === 0, version: state.version, planVersion: plan?.version ?? null,
      checks, summary, summaryText: summary.join(' '), destinations, meals: plan?.totalAllocated ?? 0,
      demoOverride, requiresDemoOverride: !refsOk,
      totalAllocated: plan?.totalAllocated ?? 0, totalMeals: plan?.totalMeals ?? totalMeals(),
      partial, unmetQuantity: unmetQty, unmetAcknowledged: ack,
      unmet: clone(plan?.unmet || []),
      ...(failed.length ? { reason: failed[0].label + ': ' + failed[0].detail,
        reasons: failed.map((c) => `${c.label}: ${c.detail}`) } : {}),
      demo: true, demoLabel: DEMO_LABEL,
    };
  },

  // Page-only human decision (never an agent tool): rejecting a plan or a
  // recovery outcome dispatches nothing and leaves operation state exactly
  // as it was — same version, plan, offers and audit. The human can still
  // review, recalculate, or approve afterwards.
  rejectPlan() {
    if (state.status === 'dispatched' || state.status === 'completed') {
      return refusal('This operation is already dispatched; there is no pending plan to reject.');
    }
    return { ok: true, rejected: true, dispatched: false, version: state.version,
      status: state.status, planVersion: state.plan?.version ?? null,
      note: 'Plan rejected by the human. Nothing was dispatched and state is unchanged.' };
  },

  confirmDispatch(input = {}) {
    const { expectedVersion, idempotencyKey } = input || {};
    if (!idempotencyKey) return refusal('idempotencyKey is required so a repeat cannot double-dispatch.');
    if ((state.status === 'dispatched' || state.status === 'completed') &&
        state.dispatch?.idempotencyKey === idempotencyKey) {
      return { ok: true, duplicate: true, status: state.status, version: state.version,
        planVersion: state.plan?.version ?? null, lines: clone(state.dispatch.lines),
        partial: state.dispatch.partial === true,
        totalAllocated: state.dispatch.totalAllocated ?? null,
        unmetQuantity: state.dispatch.unmetQuantity ?? 0,
        summary: clone(state.dispatch.summary),
        sly_data: { pickup_code: privatePickupCode },
        note: privatePickupCode ? 'Idempotent repeat: original dispatch returned.'
          : 'Idempotent repeat: original dispatch returned; the pickup code was shown ' +
            'only at dispatch time and is not stored.' };
    }
    if (expectedVersion !== state.version) {
      return refusal(`Stale version: expected ${expectedVersion}, current state is v${state.version}. ` +
        'Re-read the state and check dispatch again before confirming.');
    }
    // Approval gate: dispatch is only possible from a current plan that is
    // awaiting human approval. Creating a plan, recording offers, recovery,
    // or an agent asking is never approval by itself.
    if (state.status !== 'awaiting-approval' || state.plan?.status !== 'awaiting-approval') {
      return refusal('Dispatch requires human approval of a current plan awaiting approval ' +
        `(operation status: ${state.status}, plan status: ${state.plan?.status ?? 'none'}). ` +
        'Nothing was dispatched.');
    }
    const check = page.checkDispatch({ demoOverride: input.demoOverride === true,
      acknowledgeUnmet: input.acknowledgeUnmet === true });
    if (!check.ok) return refusal(check.reason, check.reasons, { checks: check.checks });

    let code;
    try {
      const buf = new Uint32Array(1);
      globalThis.crypto.getRandomValues(buf);
      code = `RM-${String(buf[0] % 1000000).padStart(6, '0')}`;
    } catch { code = `RM-${String(Math.floor(Math.random() * 1000000)).padStart(6, '0')}`; }
    privatePickupCode = code;
    privateDispatchKey = idempotencyKey;
    const lines = clone(state.plan.lines);
    state.plan = { ...state.plan, status: 'dispatched' };
    state.status = 'dispatched';
    state.dispatch = { at: new Date().toISOString(), idempotencyKey,
      demoOverride: check.demoOverride, planVersion: state.plan.version,
      partial: check.partial, totalAllocated: check.totalAllocated,
      totalMeals: check.totalMeals, unmet: clone(check.unmet),
      unmetQuantity: check.unmetQuantity, lines, summary: check.summary };
    audit('dispatch-confirmed',
      `Dispatch confirmed for plan v${state.plan.version}: ${check.totalAllocated} of ` +
      `${check.totalMeals} meals dispatched (allocated portion only)` +
      (check.unmetQuantity ? `; ${check.unmetQuantity} unmet meals were acknowledged and ` +
        'are not dispatched or claimed delivered' : '') +
      (check.demoOverride ? ' under the labelled simulation override (simulation, no peer references)' : '') +
      '. Pickup code issued privately; it is not in this audit trail.',
      { planVersion: state.plan.version, demoOverride: check.demoOverride,
        partial: check.partial, unmetQuantity: check.unmetQuantity }, 'visitor');
    bump();
    return { ok: true, status: state.status, version: state.version,
      planVersion: state.plan.version, lines, summary: check.summary,
      partial: check.partial, totalAllocated: check.totalAllocated,
      totalMeals: check.totalMeals, unmet: clone(check.unmet),
      unmetQuantity: check.unmetQuantity,
      note: check.partial
        ? 'Partial dispatch (simulation): only the allocated portion was dispatched; ' +
          'unmet meals are not claimed allocated or delivered.'
        : 'Dispatched (simulation).',
      sly_data: { pickup_code: code }, demo: true, demoLabel: DEMO_LABEL };
  },

  markDeliveryCompleted(input = {}) {
    const { expectedVersion, idempotencyKey } = input || {};
    if (!idempotencyKey) return refusal('idempotencyKey is required.');
    if (state.status === 'completed' && state.delivery?.idempotencyKey === idempotencyKey) {
      return { ok: true, duplicate: true, status: state.status, version: state.version, demo: true,
        note: 'Idempotent repeat of the simulation completion acknowledgement.' };
    }
    if (state.status !== 'dispatched') {
      return refusal(`Delivery can only be marked completed after dispatch (current status: ${state.status}).`);
    }
    if (expectedVersion !== state.version) {
      return refusal(`Stale version: expected ${expectedVersion}, current state is v${state.version}.`);
    }
    state.status = 'completed';
    state.plan = { ...state.plan, status: 'completed' };
    state.delivery = { at: new Date().toISOString(), idempotencyKey, demo: true };
    audit('delivery-completed',
      'Delivery marked completed — simulation acknowledgement only; no real delivery is claimed.',
      { planVersion: state.plan.version }, 'visitor');
    bump();
    return { ok: true, status: state.status, version: state.version, demo: true,
      demoLabel: DEMO_LABEL, note: 'Simulated acknowledgement only — not proof of a real delivery.' };
  },

  /* ----- page-only methods (never agent tools) ----- */
  startDemo() {
    page.resetOperation({ keepAudit: false });
    const listing = page.createListing({ preset: 'evening-harvest' });
    if (!listing.ok) return listing;
    const sim = page.simulateOffers({});
    if (!sim.ok) return sim;
    const plan = page.createRescuePlan();
    audit('demo-started', 'Operation Evening Harvest started (simulated data). ' + SIM_LABEL, {}, 'visitor');
    bump();
    return { ok: plan.ok, status: state.status, version: state.version,
      plan: clone(state.plan), offers: clone(state.offers),
      transportOffer: clone(state.transportOffer), simulation: true, label: SIM_LABEL,
      demo: true, demoLabel: DEMO_LABEL };
  },

  simulateOffers(input = {}) {
    if (!state.batches.length) return refusal('Create a listing before simulating offers.');
    const safety = safetyVerdicts();
    if (safety.some((v) => !v.ok)) {
      return refusal('Safety gate refuses this listing; simulation will not match unsafe food.',
        safety.flatMap((v) => v.reasons));
    }
    const includeSecondWindow = input.includeSecondWindow === true;
    const betaWithdrawn = input.betaWithdrawn === true;
    const volunteerUnavailable = input.volunteerUnavailable === true;
    const request = offerRequest(includeSecondWindow);
    const now = effectiveNow();
    let alphaRaw, betaRaw, transportRaw;
    try {
      alphaRaw = evaluateCapacityOffer(clone(NGO_ALPHA), clone(request), now);
      const betaProfile = clone(NGO_BETA);
      if (betaWithdrawn && betaProfile) betaProfile.withdrawn = true;
      betaRaw = evaluateCapacityOffer(betaProfile, clone(request), now);
      const volunteers = clone(VOLUNTEERS || []).map((v) => {
        const isPrimary = /aarav/i.test(`${v.id} ${v.firstName} ${v.name}`) ||
          String(v.id) === String(state.transportOffer?.volunteerId || '');
        return volunteerUnavailable && isPrimary ? { ...v, available: false } : v;
      });
      transportRaw = evaluateTransportOffer(volunteers, clone(request), now);
    } catch (err) { return refusal(`Simulation failed: ${err.message}`); }

    const alpha = normalizeOffer(alphaRaw, NGO_ALPHA?.id, 'simulated');
    let beta = normalizeOffer(betaRaw, NGO_BETA?.id, 'simulated');
    if (betaWithdrawn && beta && beta.lines.length) {
      // Deterministic guard: a withdrawn kitchen cannot hold lines.
      beta = { ...beta, status: 'invalidated', lines: [],
        rejections: state.batches.map((b) => ({ batchId: batchIdOf(b),
          reasons: ['NGO Beta has withdrawn (simulated).'] })) };
    }
    if (betaWithdrawn && beta) beta.status = 'invalidated';
    const transport = normalizeTransport(transportRaw, 'simulated');
    if (volunteerUnavailable && transport && /aarav/i.test(
        `${transport.volunteerId} ${transport.volunteerName}`)) {
      transport.status = 'none'; transport.volunteerId = ''; transport.volunteerName = '';
      transport.rejections = [...transport.rejections,
        { subjectId: 'aarav', volunteerName: 'Aarav', reasons: ['Unavailable (simulated).'] }];
    }
    state.offers = [alpha, beta].filter(Boolean);
    state.transportOffer = transport;
    state.reservationRefs = {}; state.assignmentRef = null;
    state.demoFlags = { betaWithdrawn, volunteerUnavailable, secondWindow: includeSecondWindow };
    if (state.status !== 'recovery-needed') state.status = 'offers-recorded';
    audit('offers-simulated',
      `Simulated offers: Alpha ${alpha?.lines.reduce((s, l) => s + l.quantity, 0) ?? 0} meals, ` +
      `Beta ${beta?.lines.reduce((s, l) => s + l.quantity, 0) ?? 0} meals` +
      (includeSecondWindow ? ' (Alpha second window included)' : '') +
      `, transport ${transport?.volunteerName || 'none eligible'}. ${SIM_LABEL}`,
      { includeSecondWindow, betaWithdrawn, volunteerUnavailable }, 'visitor');
    bump();
    return { ok: true, simulation: true, label: SIM_LABEL, offers: clone(state.offers),
      transportOffer: clone(state.transportOffer), version: state.version, status: state.status,
      demo: true, demoLabel: DEMO_LABEL };
  },

  recalculate() {
    // Recovery-aware recalculation used by the command centre button.
    const sim = page.simulateOffers({
      includeSecondWindow: state.demoFlags.betaWithdrawn || state.recovery?.event === 'beta-withdrawn',
      betaWithdrawn: state.demoFlags.betaWithdrawn,
      volunteerUnavailable: state.demoFlags.volunteerUnavailable,
    });
    if (!sim.ok) return sim;
    return page.createRescuePlan();
  },

  resetOperation() {
    state = freshState();
    privateDetails = { exactAddress: '', phone: '' };
    store.remove(PRIVATE_KEY);
    privatePickupCode = null; privateDispatchKey = null;
    audit('operation-reset', 'Operation reset. Simulated data only.', {}, 'visitor');
    save(); renderAll();
    return { ok: true, status: state.status, version: state.version, demo: true, demoLabel: DEMO_LABEL };
  },

  setPrivateDetails(input = {}) {
    // Page-only validation. Values are never echoed in the result, audit,
    // public state, logs, URLs, or peer payloads. Both fields empty clears.
    const exactAddress = str(input?.exactAddress);
    const phone = str(input?.phone);
    const problems = [];
    if (exactAddress.length > 300) problems.push('Exact pickup address is too long (300 characters maximum).');
    if (phone) {
      const digits = phone.replace(/\D/g, '');
      if (!/^[+()\-.\s\d]+$/.test(phone) || digits.length < 7 || digits.length > 15) {
        problems.push('Contact phone does not look like a phone number (7–15 digits; +, spaces, brackets and dashes allowed).');
      }
    }
    if (problems.length) {
      return refusal('Private details were not saved. Fix the highlighted field and try again.',
        problems, { stored: false });
    }
    privateDetails = { exactAddress, phone };
    store.set(PRIVATE_KEY, JSON.stringify(privateDetails));
    renderAll();
    return { ok: true, stored: true, cleared: !exactAddress && !phone,
      note: 'Stored on this page/origin only. Never sent to agents, peers, audit, plans, or URLs.' };
  },

  recordReservationRef(input = {}) {
    const ngoId = str(input.ngoId), reference = str(input.reference);
    if (!ngoId || !reference) return refusal('ngoId and reference are both required.');
    if (state.reservationRefs[ngoId] === reference) {
      return { ok: true, duplicate: true, ngoId, reference, version: state.version,
        note: 'Duplicate reservation reference: idempotent no-op.' };
    }
    state.reservationRefs[ngoId] = reference;
    state.offers = state.offers.map((o) => o.ngoId === ngoId ? { ...o, reservationRef: reference } : o);
    if (state.plan) {
      state.plan = { ...state.plan, lines: state.plan.lines.map((l) =>
        l.ngoId === ngoId ? { ...l, reservationRef: reference } : l) };
    }
    audit('reservation-recorded',
      `Reservation reference recorded for ${ngoLabel(ngoId)}: ${reference}.`,
      { ngoId, reference }, 'visitor');
    bump();
    return { ok: true, ngoId, reference, version: state.version };
  },

  recordAssignmentRef(input = {}) {
    const reference = str(input.reference);
    if (!reference) return refusal('reference is required.');
    if (state.assignmentRef === reference) {
      return { ok: true, duplicate: true, reference, version: state.version,
        note: 'Duplicate assignment reference: idempotent no-op.' };
    }
    state.assignmentRef = reference;
    if (state.transportOffer) state.transportOffer = { ...state.transportOffer, assignmentRef: reference };
    if (state.plan?.transport) {
      state.plan = { ...state.plan, transport: { ...state.plan.transport, assignmentRef: reference } };
    }
    audit('assignment-recorded', `Transport assignment reference recorded: ${reference}.`,
      { reference }, 'visitor');
    bump();
    return { ok: true, reference, version: state.version };
  },

  acknowledgeUnmet(input = {}) {
    state.unmetAcknowledged = input.acknowledged !== false;
    audit('unmet-acknowledged',
      state.unmetAcknowledged ? 'Unmet meals explicitly acknowledged by the visitor.'
        : 'Unmet acknowledgement withdrawn.', {}, 'visitor');
    bump();
    return { ok: true, unmetAcknowledged: state.unmetAcknowledged, version: state.version };
  },

  pauseCountdown() {
    if (!state.countdown.paused) {
      state.countdown.paused = true;
      state.countdown.pausedAt = Date.now();
      audit('countdown-paused', 'Demo countdown paused (page clock only).', {}, 'visitor');
      bump();
    }
    return { ok: true, paused: true, version: state.version };
  },

  resumeCountdown() {
    if (state.countdown.paused) {
      state.countdown.accumulatedPauseMs += Date.now() - (state.countdown.pausedAt || Date.now());
      state.countdown.paused = false;
      state.countdown.pausedAt = null;
      audit('countdown-resumed', 'Demo countdown resumed.', {}, 'visitor');
      bump();
    }
    return { ok: true, paused: false, version: state.version };
  },
};

export const App = { page };
export default App;

/* ---------- DOM wiring (guarded; same App.page methods as the buttons) ---------- */
const $ = (id) => (typeof document === 'undefined' ? null : document.getElementById(id));
let lastMapSig = '';
let dialogDispatch = null; // {version, idempotencyKey}
let deliveryKey = null;

function announce(message) {
  const el = $('announcer');
  if (el) el.textContent = message;
}
function showResult(el, result, successText) {
  if (!el) { announce(result?.ok ? successText : (result?.reason || 'Something was refused.')); return; }
  if (result?.ok) {
    el.innerHTML = `<div class="notice good" role="status">${esc(successText)}</div>`;
    announce(successText);
  } else {
    const reasons = asArray(result?.reasons).length ? result.reasons : [result?.reason || 'Refused.'];
    el.innerHTML = `<div class="notice bad" role="alert"><strong>Refused.</strong>` +
      `<ul class="tight">${reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>`;
    announce(`Refused. ${reasons[0]}`);
  }
}
function statusWord(s) {
  return { idle: 'No operation yet', 'listing-ready': 'Listing ready',
    'safety-refused': 'Safety gate refused', 'offers-recorded': 'Offers recorded',
    'awaiting-approval': 'Awaiting your approval', 'recovery-needed': 'Rescue Recovery needed',
    dispatched: 'Dispatched (simulation)', completed: 'Completed (simulation acknowledgement)' }[s] || s;
}
function batchName(id) {
  const b = state.batches.find((x) => batchIdOf(x) === String(id));
  return b ? `${b.batchId} · ${b.foodName}` : String(id);
}
function remainingText(iso) {
  if (!iso) return '—';
  const ms = new Date(iso).getTime() - effectiveNow().getTime();
  if (ms <= 0) return 'deadline passed';
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return `${h}h ${String(m).padStart(2, '0')}m ${String(sec).padStart(2, '0')}s` +
    (state.countdown.paused ? ' (paused)' : '');
}
function updateCountdowns() {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('[data-countdown-for]').forEach((el) => {
    const iso = el.dataset.countdownFor === 'safeuse'
      ? earliest('verifiedSafeUseDeadline') : earliest('collectionDeadline');
    el.textContent = remainingText(iso);
    el.classList.toggle('urgent', Boolean(iso) &&
      new Date(iso).getTime() - effectiveNow().getTime() < 30 * 60 * 1000);
  });
  const c = $('countdown-collection-deadline');
  if (c) c.textContent = fmtTime(earliest('collectionDeadline'));
  const v = $('countdown-safeuse-deadline');
  if (v) v.textContent = fmtTime(earliest('verifiedSafeUseDeadline'));
}

function dashboardUrl(peer) {
  const section = {seva_kitchen_alpha:'alpha',hope_tiffin_beta:'beta',swiftseva_riders:'riders'}[peer.networkName];
  return section ? 'partners.html#' + section : 'command.html';
}

function renderPeerCards() {
  const el = $('peer-cards');
  if (el) {
    el.innerHTML = (PEERS || []).map((p) => `<article class="card">
      <p class="eyebrow">${esc(p.role || 'Peer site')}</p>
      <h3>${esc(p.name || p.id)}</h3>
      <p class="small muted">Independent site, own origin, own agent network
        <code>${esc(p.networkName || '')}</code>. Simulated data.</p>
      <p><code>${esc(p.networkUrl || '')}</code></p>
      <p class="controls">
        <a class="btn secondary" href="${dashboardUrl(p)}">Open dashboard</a>
        <a class="btn secondary" href="network.html">Inspect manifest</a>
      </p></article>`).join('');
  }
  const beta = peerByRole(/beta|hope/i), riders = peerByRole(/rider|swift|transport|volunteer/i),
    alpha = peerByRole(/alpha|seva/i);
  if ($('open-beta') && beta) $('open-beta').href = dashboardUrl(beta);
  if ($('open-riders') && riders) $('open-riders').href = dashboardUrl(riders);
  if ($('open-alpha') && alpha) $('open-alpha').href = dashboardUrl(alpha);
}

function renderBatches() {
  const html = state.batches.length ? `<div class="grid cols3">${state.batches.map((b) => {
    const verdict = safetyVerdicts([b])[0];
    return `<article class="card">
      <p class="eyebrow">Batch ${esc(b.batchId)} · ${esc(b.category)}</p>
      <h3>${esc(b.foodName)}</h3>
      <p><span class="metric">${esc(b.quantityMeals)}</span> meals</p>
      <p>${b.vegetarian ? '<span class="tag">vegetarian</span>' : ''}${b.vegan ? '<span class="tag">vegan</span>' : ''}
      ${b.allergens.length ? b.allergens.map((a) => `<span class="tag">${esc(a)}</span>`).join('')
        : '<span class="tag good">no allergens declared</span>'}</p>
      <ul class="tight small">
        <li>Prepared: ${esc(fmtTime(b.preparedAt))}</li>
        <li>Collect by: ${esc(fmtTime(b.collectionDeadline))}</li>
        <li>Verified safe-use until: ${esc(fmtTime(b.verifiedSafeUseDeadline))}</li>
        <li>Packaging: ${b.packagingSealed ? 'sealed' : 'NOT sealed'} · Storage: ${esc(b.storageRequired)}</li>
        <li>Pickup area: ${esc(b.pickupArea)} (exact address stays private on this page)</li>
      </ul>
      <p>${verdict.ok ? '<span class="tag good">Safety gate: pass</span>'
        : `<span class="tag bad">Safety gate: refused</span></p>
           <ul class="tight small">${verdict.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>`}
    </article>`;
  }).join('')}</div>`
    : '<p class="muted">No batches yet. Start the Evening Harvest simulation or create a listing in the restaurant portal.</p>';
  if ($('batch-list')) $('batch-list').innerHTML = html;
  if ($('inventory')) $('inventory').innerHTML = html;
  const safetyEl = $('safety-list');
  if (safetyEl) {
    const verdicts = safetyVerdicts();
    safetyEl.innerHTML = verdicts.length ? `<ul class="tight">${verdicts.map((v) =>
      `<li><strong>${esc(batchName(v.batchId))}:</strong> ${v.ok ? 'pass' : 'REFUSED — ' + esc(v.reasons.join(' '))}</li>`).join('')}</ul>
      <p class="small muted">Collection deadline ≠ verified safe-use deadline. Safety is never
      inferred from a countdown alone, and RescueMesh does not certify real food safety.</p>`
      : '<p class="muted">Nothing to check yet.</p>';
  }
}

function renderOffers() {
  const el = $('offer-list');
  if (el) {
    el.innerHTML = state.offers.length ? `<div class="grid cols2">${state.offers.map((o) => `
      <article class="card offer-card ${o.status === 'invalidated' ? 'invalidated' : ''}">
        <p class="eyebrow">${esc(ngoLabel(o.ngoId))}</p>
        <h3>${o.lines.reduce((s, l) => s + l.quantity, 0)} meals offered
          ${o.status === 'invalidated' ? '<span class="tag bad">invalidated</span>' : ''}</h3>
        <p class="small">${esc(o.summary || '')}</p>
        <ul class="tight">${o.lines.map((l) =>
          `<li>${l.quantity} meals from ${esc(batchName(l.batchId))}${l.window ? ` · ${esc(l.window)}` : ''}</li>`).join('') ||
          '<li>No lines accepted.</li>'}</ul>
        ${o.rejections.length ? `<h4>Rejected, with reasons</h4><ul class="tight">${o.rejections.map((r) =>
          `<li>${esc(batchName(r.batchId))}: ${esc(r.reasons.join(' '))}</li>`).join('')}</ul>` : ''}
        <p class="small muted">Offer <code>${esc(o.offerId)}</code>${o.expiresAt ? ` · expires ${esc(fmtTime(o.expiresAt))}` : ''}
          ${o.reservationRef ? ` · reservation ${esc(o.reservationRef)}` : ''}<br>${esc(o.provenanceLabel || '')}</p>
      </article>`).join('')}</div>`
      : '<p class="muted">No offers yet. Run the labelled simulation, or ask the peer kitchens through the assistant below.</p>';
  }
  const t = $('transport-card');
  if (t) {
    const o = state.transportOffer;
    t.innerHTML = o ? `<article class="card offer-card ${o.status === 'invalidated' ? 'invalidated' : ''}">
      <p class="eyebrow">SwiftSeva Riders — Volunteer Transport (simulation)</p>
      <h3>${o.volunteerId ? esc(o.volunteerName || o.volunteerId) : 'No eligible transport'}</h3>
      <p class="small">${esc(o.summary || '')}</p>
      ${o.rejections?.length ? `<h4>Not eligible, with reasons</h4><ul class="tight">${o.rejections.map((r) =>
        `<li>${esc(r.volunteerName || r.subjectId || 'Volunteer')}: ${esc(asArray(r.reasons).join(' '))}</li>`).join('')}</ul>` : ''}
      <p class="small muted">${o.assignmentRef ? `Assignment ${esc(o.assignmentRef)} · ` : ''}${esc(o.provenanceLabel || '')}
      No live GPS exists; any progress shown is simulated.</p></article>`
      : '<p class="muted">No transport offer yet.</p>';
  }
}

function renderPlan() {
  const plan = state.plan;
  const alloc = $('allocation-list');
  if (alloc) {
    alloc.innerHTML = plan?.lines?.length ? `<table>
      <thead><tr><th>Batch</th><th>Meals</th><th>Destination</th><th>Reservation</th></tr></thead>
      <tbody>${plan.lines.map((l) => `<tr><td>${esc(batchName(l.batchId))}</td><td>${l.quantity}</td>
        <td>${esc(ngoLabel(l.ngoId))}</td><td>${esc(l.reservationRef || state.reservationRefs[l.ngoId] || '—')}</td></tr>`).join('')}
      </tbody></table>
      <p>Plan v${plan.version}${plan.supersedes ? ` (supersedes v${plan.supersedes})` : ''} ·
      ${plan.totalAllocated}/${plan.totalMeals} meals allocated ·
      transport: ${esc(plan.transport?.volunteerName || plan.transport?.volunteerId || 'none')} ·
      status: ${esc(plan.status)}</p>
      <p><strong>${esc(plan.label || '')}</strong></p>`
      : plan ? `<p><strong>${esc(plan.label || 'No meals allocated.')}</strong></p>
        <p>Plan v${plan.version} · 0/${plan.totalMeals} meals allocated · status: ${esc(plan.status)}.
        This plan cannot be dispatched.</p>`
      : '<p class="muted">No allocation plan yet.</p>';
  }
  if ($('plan-diff')) {
    $('plan-diff').innerHTML = plan?.diff?.length
      ? `<h4>What changed and why</h4><ul class="tight">${plan.diff.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>` : '';
  }
  if ($('unmet-list')) {
    $('unmet-list').innerHTML = plan?.unmet?.length
      ? `<div class="notice bad"><strong>Unmet:</strong><ul class="tight">${plan.unmet.map((u) =>
          `<li>${u.quantity} meals${u.batchId ? ` from ${esc(batchName(u.batchId))}` : ''}` +
          `${u.reasons?.length ? ' — ' + esc(u.reasons.join(' ')) : ''}</li>`).join('')}</ul></div>` : '';
  }
  const scores = $('score-list');
  if (scores) {
    scores.innerHTML = plan?.scores?.length ? plan.scores.map((s) => {
      const value = Math.max(0, Math.min(100, num(s.score)));
      return `<div><strong>${esc(s.subjectId || s.ngoId || s.volunteerId || 'Subject')}</strong>
        — compatibility ${esc(s.score)}${s.blockers?.length ? ' · blocked' : ''}
        <div class="score-bar" aria-hidden="true"><div style="width:${value}%"></div></div>
        ${asArray(s.reasons).length ? `<ul class="tight small">${asArray(s.reasons).map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
        ${asArray(s.blockers).length ? `<ul class="tight small">${asArray(s.blockers).map((r) => `<li>Blocker: ${esc(r)}</li>`).join('')}</ul>` : ''}
      </div>`;
    }).join('') : '<p class="muted">Compatibility scores appear with a plan. Hard constraints ' +
      '(safety, allergens, dietary, capacity, windows, insulation) are checked before any score.</p>';
  }
  if (alloc && plan && state.status === 'recovery-needed') {
    const warning = document.createElement('strong');
    warning.textContent = 'Previous plan for comparison only. Dispatch blocked.';
    alloc.prepend(warning);
  }
  const rec = $('recovery-banner');
  if (rec) {
    rec.hidden = !($('recovery-guide')?.hidden ?? true);
    rec.innerHTML = state.status === 'recovery-needed' && state.recovery
      ? `<div class="notice bad" role="alert"><strong>Rescue Recovery.</strong>
         ${esc(state.recovery.explanation)}
         <ul class="tight">${state.recovery.diff.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
         <p>Next: recalculate (Alpha second window / backup rider), review the new plan diff, then approve.</p></div>` : '';
  }
  const approval = $('approval-summary');
  if (approval) {
    approval.innerHTML = plan
      ? `<p>Plan v${plan.version} is <strong>${esc(plan.status)}</strong>. Dispatch needs every check
         below to pass, reservation/assignment references from the peer sites — or the explicitly
         labelled simulation override — and your confirmation in the dialog.</p>`
      : '<p class="muted">Nothing awaiting approval yet.</p>';
  }
  const partialNotice = $('partial-plan-notice');
  if (partialNotice) {
    const unmetQty = (plan?.unmet || []).reduce((s, u) => s + u.quantity, 0);
    partialNotice.innerHTML = plan?.partial
      ? `<div class="notice bad" role="alert"><strong>${plan.totalAllocated === 0
          ? 'No allocation — no alternative found.' : 'Partial plan — not a full allocation.'}</strong>
         ${esc(plan.label || '')}
         ${unmetQty ? `Approving requires ticking the unmet acknowledgement below and dispatches
           only the ${plan.totalAllocated} allocated meal(s); the ${unmetQty} unmet meal(s) will not
           be dispatched or delivered by this plan.` : ''}
         Rejecting dispatches nothing and leaves state unchanged.</div>`
      : '';
  }
  const reveal = $('private-reveal');
  if (reveal) {
    const dispatched = state.status === 'dispatched' || state.status === 'completed';
    reveal.innerHTML = dispatched ? `<div class="notice good">
      <strong>${state.dispatch?.partial ? 'Partial dispatch (simulation) — allocated portion only.'
        : 'Dispatched (simulation).'}</strong>
      ${state.dispatch?.partial ? `<br>${state.dispatch.totalAllocated} of ${state.dispatch.totalMeals}
        meals dispatched; ${state.dispatch.unmetQuantity} unmet meals were acknowledged and are
        not claimed allocated or delivered.` : ''}
      ${privatePickupCode ? `Pickup code for this page only: <strong>${esc(privatePickupCode)}</strong>.` : ''}
      ${privateDetails.exactAddress ? `<br>Exact pickup address (this page only, never sent to agents): ${esc(privateDetails.exactAddress)}` : ''}
      ${privateDetails.phone ? `<br>Contact phone (this page only): ${esc(privateDetails.phone)}` : ''}
      <br><span class="small">In a real deployment these would reach the assigned rider through
      their own channel; this simulation keeps them on your page.</span></div>` : '';
  }
  const mapEl = $('route-map');
  if (mapEl) {
    const sig = JSON.stringify([plan?.version, plan?.lines, state.status,
      state.transportOffer?.volunteerId]);
    if (sig !== lastMapSig) { lastMapSig = sig; renderMap(mapEl, plan, page.getState()); }
  }
}

function renderAudit() {
  const el = $('audit-list');
  if (el) {
    el.innerHTML = state.audit.length ? [...state.audit].slice(-30).reverse().map((e) =>
      `<li><time datetime="${esc(e.at)}">${esc(new Date(e.at).toLocaleTimeString())}</time>
       <span><strong>${esc(e.type === 'demo-started' ? 'simulation started' : e.type)}</strong> · ${esc(e.actor)} — ${esc(e.summary)}</span></li>`).join('')
      : '<li class="muted">No audit events yet.</li>';
  }
}

// A recovery retains the original plan for comparison. Only count still-valid kitchen lines.
function kitchenCoverage() {
  const plan = state.plan;
  const withdrawn = state.status === 'recovery-needed' && state.demoFlags.betaWithdrawn;
  const allocated = !plan ? 0 : withdrawn
    ? plan.lines.reduce((n, line) => n + (isBetaId(line.ngoId) ? 0 : line.quantity), 0)
    : plan.totalAllocated;
  return { allocated, unmet: plan ? Math.max(0, plan.totalMeals - allocated) : 0 };
}

function renderDrill() {
  const guide = $('recovery-guide');
  if (!guide) return;
  const plan = state.plan;
  const idle = state.status === 'idle';
  const simulation = state.offers.length && state.offers.every(o => o.provenance === 'simulated');
  const recovering = state.status === 'recovery-needed' && state.recovery?.simulated;
  const ready = state.status === 'awaiting-approval' && plan?.complete;
  guide.hidden = !(idle || (simulation && (recovering || ready) &&
    state.audit.some(entry => entry.type === 'demo-started')));
  if (guide.hidden) return;
  const [title, copy, label, target] = idle
    ? ['What if a kitchen pulls out?', 'Plan 40 meals, simulate a withdrawal and find another kitchen window. No peer calls or real deliveries.', 'Plan 40 meals', 'start-demo']
    : recovering
    ? ['Dispatch blocked', state.recovery.event === 'beta-withdrawn'
        ? 'Hope withdrew. Check whether Seva can take a second collection.'
        : 'The kitchen allocations remain. A replacement rider must be checked.', 'Recalculate allocation', 'recalculate']
    : state.recovery
    ? ['New plan ready for review', 'Compare the previous plan with the new allocation. Dispatch still requires fresh human approval.', 'Review the new plan', 'approval-heading']
    : ['Two kitchens, one constraint', 'Hope cannot accept the milk batch. Seva takes it. Now simulate Hope withdrawing its offer.', 'Simulate Hope withdrawing', 'trigger-beta-sim'];
  const { allocated, unmet } = kitchenCoverage();
  guide.classList.toggle('needs-recovery', Boolean(recovering));
  $('drill-count').hidden = idle;
  $('drill-count').textContent = idle ? '' : allocated + ' of ' + plan.totalMeals + ' placed | ' + unmet + ' unmet';
  $('drill-title').textContent = title;
  $('drill-copy').textContent = copy;
  $('drill-step').textContent = label;
  $('drill-step').dataset.target = target;
}

function renderAll() {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('[data-demo-label]').forEach((el) => { el.textContent = "Simulated data"; });
  if ($('op-status')) $('op-status').textContent = statusWord(state.status);
  if ($('op-version')) $('op-version').textContent =
    `State v${state.version}${state.plan ? ` · plan v${state.plan.version}` : ''} · Simulated data`;
  if ($('qty-total')) $('qty-total').textContent = totalMeals();
  const coverage = kitchenCoverage();
  if ($('qty-allocated')) $('qty-allocated').textContent = coverage.allocated;
  if ($('qty-unmet')) $('qty-unmet').textContent = coverage.unmet;
  renderDrill();
  if ($('home-status')) $('home-status').textContent =
    `Current operation: ${statusWord(state.status)} · ${totalMeals()} meals listed · Simulated data.`;
  const pauseBtn = $('pause-countdown');
  if (pauseBtn) pauseBtn.textContent = state.countdown.paused ? 'Resume countdown' : 'Pause countdown';
  const ack = $('ack-unmet');
  if (ack) ack.checked = state.unmetAcknowledged;
  const completeBtn = $('mark-completed');
  if (completeBtn) completeBtn.disabled = state.status !== 'dispatched';
  const dispatchBtn = $('open-dispatch-dialog');
  if (dispatchBtn) dispatchBtn.disabled = state.status !== 'awaiting-approval';
  renderPeerCards(); renderBatches(); renderOffers(); renderPlan(); renderAudit();
  updateCountdowns();
}

function expiredPreset() {
  const now = effectiveNow();
  let batches;
  try { batches = eveningHarvestBatches(now).map((b, i) => normalizeBatch(b, i)); }
  catch { batches = []; }
  if (!batches.length) {
    batches = [normalizeBatch({ batchId: 'BX', foodName: 'Expired simulation batch', quantityMeals: 10,
      allergens: ['unknown'], vegetarian: true, category: 'cooked-meals', packagingSealed: false,
      storageRequired: 'unknown' }, 0)];
  }
  const past = (mins) => new Date(now.getTime() - mins * 60000).toISOString();
  return page.createListing({ batches: batches.map((b) => ({ ...b,
    preparedAt: past(60 * 10), collectionDeadline: past(120),
    verifiedSafeUseDeadline: past(60), packagingSealed: false })) });
}

function gatherBatchForm() {
  const val = (id) => $(id)?.value?.trim() || '';
  const allergens = [...document.querySelectorAll('input[name="allergen"]:checked')]
    .map((i) => i.value);
  const toIso = (id) => { const v = val(id); return v ? new Date(v).toISOString() : null; };
  return {
    batchId: val('f-batch-id') || undefined,
    foodName: val('f-food-name'), quantityMeals: Number(val('f-quantity')),
    category: val('f-category') || 'cooked-meals', allergens,
    vegetarian: $('f-vegetarian')?.checked !== false, vegan: $('f-vegan')?.checked === true,
    preparedAt: toIso('f-prepared'), collectionDeadline: toIso('f-collection'),
    verifiedSafeUseDeadline: toIso('f-safeuse'),
    packagingSealed: $('f-sealed')?.checked === true,
    storageRequired: val('f-storage') || 'hot-held',
    pickupArea: val('f-area') || PICKUP?.area || 'Indiranagar',
  };
}

async function runDiscovery() {
  const el = $('peer-discovery');
  if (!el) return;
  el.innerHTML = '<p role="status">Fetching public manifests (discovery only — no agent runs, no consent needed for a public file)…</p>';
  const results = await Promise.all((PEERS || []).map((p) => fetchPeerManifest(p)));
  el.innerHTML = `<ul class="tight">${results.map((r) => {
    const verdict = peerManifestVerdict(r);
    return `<li>
    <strong>${esc(r.peer.name)}</strong> (${esc(r.peer.role)}):
    ${verdict.ok ? `<span class="peer-status ok">manifest reachable</span> · network <code>${esc(verdict.networkName)}</code>` +
      (verdict.frontAgent ? ` · front agent ${esc(verdict.frontAgent)}` : '')
      : `<span class="peer-status bad">not reachable — ${esc(verdict.error)}. No offer was recorded from this peer.</span>`}
    · <a href="${esc(r.peer.pageUrl)}" target="_blank" rel="noopener noreferrer">open site</a>
    · <a href="network.html">explorer</a></li>`;
  }).join('')}</ul>
    <p class="small muted">Manifest fetches prove discovery only. Asking a peer agent happens in the
    assistant below, after a consent card, and the peer network runs in your browser.</p>`;
}

function bind() {
  const on = (id, event, fn) => { const el = $(id); if (el) el.addEventListener(event, fn); };

  const launch = () => {
    const r = page.startDemo();
    if (r.ok) globalThis.location.href = 'command.html';
    else showResult($('home-result'), r, '');
  };
  on('launch-demo', 'click', launch);
  on('launch-demo-2', 'click', launch);
  on('drill-step', 'click', () => {
    const target = $('drill-step').dataset.target;
    if (target === 'approval-heading') {
      $(target).tabIndex = -1;
      $(target).focus();
      $(target).scrollIntoView({ block: 'center' });
    } else if (['start-demo', 'trigger-beta-sim', 'recalculate'].includes(target)) {
      $(target).click();
    }
  });
  on('start-demo', 'click', () => showResult($('command-result'), page.startDemo(),
    'Operation Evening Harvest is live: plan v1 awaiting approval (simulation).'));
  on('simulate-offers', 'click', () => showResult($('command-result'), page.simulateOffers({
    includeSecondWindow: $('toggle-second-window')?.checked === true,
    betaWithdrawn: $('toggle-beta-withdrawn')?.checked === true,
    volunteerUnavailable: $('toggle-volunteer-unavailable')?.checked === true,
  }), 'Simulated offers recorded. No peer agents were called.'));
  on('create-plan', 'click', () => {
    const r = page.createRescuePlan();
    showResult($('command-result'), r, r.partial
      ? `${r.label} Review the unmet meals and reasons before deciding.`
      : 'Plan created and awaiting your approval.');
  });
  on('recalculate', 'click', () => {
    const r = page.recalculate();
    showResult($('command-result'), r, r.partial
      ? `Recalculated: ${r.label} Review the diff and unmet reasons before deciding.`
      : 'Recalculated: review the new plan and its diff before approving.');
  });
  on('reject-plan', 'click', () => showResult($('command-result'), page.rejectPlan(),
    'Plan rejected. Nothing was dispatched and state is unchanged.'));
  on('reset-operation', 'click', () => showResult($('command-result'), page.resetOperation(),
    'Operation reset.'));
  on('expired-preset', 'click', () => showResult($('command-result'), expiredPreset(),
    'Expired preset accepted (unexpected).'));
  on('expired-preset-restaurant', 'click', () => showResult($('listing-result'), expiredPreset(),
    'Expired preset accepted (unexpected).'));
  on('preset-evening', 'click', () => showResult($('listing-result'),
    page.createListing({ preset: 'evening-harvest' }),
    'Evening Harvest listing created: 40 meals in 3 batches, safety gate passed.'));
  on('trigger-beta-sim', 'click', () => {
    const r = page.triggerRecovery({ event: 'beta-withdrawn', simulated: true });
    if (r.ok && $('toggle-beta-withdrawn')) $('toggle-beta-withdrawn').checked = true;
    showResult($('command-result'), r,
      'Hope withdrew. Dispatch is blocked until the allocation is recalculated and approved.');
  });
  on('trigger-volunteer-sim', 'click', () => {
    const r = page.triggerRecovery({ event: 'volunteer-unavailable', simulated: true });
    if (r.ok && $('toggle-volunteer-unavailable')) $('toggle-volunteer-unavailable').checked = true;
    showResult($('command-result'), r,
      'Volunteer unavailability simulated. Recalculate for a backup rider or an honest none.');
  });
  on('pause-countdown', 'click', () => {
    if (state.countdown.paused) page.resumeCountdown(); else page.pauseCountdown();
  });
  on('retry-discovery', 'click', runDiscovery);
  on('retry-explorer', 'click', () => renderExplorer($('explorer')));
  on('ack-unmet', 'change', (e) => page.acknowledgeUnmet({ acknowledged: e.target.checked }));

  on('record-reservation', 'click', () => showResult($('command-result'),
    page.recordReservationRef({ ngoId: $('res-ngo')?.value, reference: $('res-ref')?.value }),
    'Reservation reference recorded.'));
  on('record-assignment', 'click', () => showResult($('command-result'),
    page.recordAssignmentRef({ reference: $('assign-ref')?.value }),
    'Assignment reference recorded.'));

  on('check-dispatch', 'click', () => {
    const check = page.checkDispatch({ demoOverride: $('demo-override')?.checked === true });
    const el = $('dispatch-check');
    if (el) el.innerHTML = `<ul class="tight">${check.checks.map((c) =>
      `<li>${c.ok ? '✓' : '✗'} <strong>${esc(c.label)}:</strong> ${esc(c.detail)}</li>`).join('')}</ul>` +
      (check.ok ? '<p><strong>Ready.</strong> Open the confirmation dialog to dispatch.</p>'
        : `<p><strong>Not ready:</strong> ${esc(check.reason)}</p>`);
    announce(check.ok ? 'Dispatch check passed.' : `Dispatch check failed: ${check.reason}`);
  });

  on('open-dispatch-dialog', 'click', () => {
    const demoOverride = $('demo-override')?.checked === true;
    const check = page.checkDispatch({ demoOverride });
    const dialog = $('dispatch-dialog');
    if (!check.ok) {
      showResult($('command-result'), check, '');
      const el = $('dispatch-check');
      if (el) el.innerHTML = `<ul class="tight">${check.checks.map((c) =>
        `<li>${c.ok ? '✓' : '✗'} <strong>${esc(c.label)}:</strong> ${esc(c.detail)}</li>`).join('')}</ul>`;
      return;
    }
    dialogDispatch = { version: check.version, demoOverride,
      acknowledgeUnmet: check.unmetAcknowledged === true,
      idempotencyKey: safeMakeId('dispatch') };
    if ($('dispatch-dialog-summary')) {
      $('dispatch-dialog-summary').innerHTML =
        `<ul class="tight">${check.summary.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`;
    }
    if ($('dispatch-dialog-error')) $('dispatch-dialog-error').innerHTML = '';
    if (dialog?.showModal) {
      dialog.showModal();
      dialog.querySelector('#cancel-dispatch')?.focus(); // never land on irreversible confirm
    } else if (dialog) dialog.setAttribute('open', '');
  });
  on('cancel-dispatch', 'click', () => {
    $('dispatch-dialog')?.close?.();
    dialogDispatch = null;
    showResult($('command-result'), page.rejectPlan(),
      'Dispatch cancelled. Nothing was dispatched and state is unchanged.');
  });
  on('confirm-dispatch', 'click', () => {
    if (!dialogDispatch) return;
    const r = page.confirmDispatch({ expectedVersion: dialogDispatch.version,
      idempotencyKey: dialogDispatch.idempotencyKey, demoOverride: dialogDispatch.demoOverride,
      acknowledgeUnmet: dialogDispatch.acknowledgeUnmet === true });
    if (r.ok) {
      $('dispatch-dialog')?.close?.();
      showResult($('command-result'), r, r.partial
        ? `Partial dispatch (simulation): ${r.totalAllocated} allocated meals dispatched; ` +
          `${r.unmetQuantity} unmet meals are not dispatched or claimed delivered. ` +
          'The pickup code is shown on this page only, never in the audit trail.'
        : 'Dispatched (simulation). The pickup code is shown on this page only, never in the audit trail.');
    } else if ($('dispatch-dialog-error')) {
      $('dispatch-dialog-error').innerHTML =
        `<div class="notice bad" role="alert">${esc(r.reason)}</div>`;
      dialogDispatch = null;
    }
  });
  on('mark-completed', 'click', () => {
    deliveryKey = deliveryKey || safeMakeId('delivery');
    const r = page.markDeliveryCompleted({ expectedVersion: state.version, idempotencyKey: deliveryKey });
    if (r.ok) deliveryKey = null;
    showResult($('command-result'), r,
      'Marked completed — simulation acknowledgement only, not a real delivery claim.');
  });

  // Restaurant portal
  const form = $('batch-form');
  if (form) form.addEventListener('submit', (e) => e.preventDefault());
  on('create-listing', 'click', () => {
    const batch = gatherBatchForm();
    showResult($('listing-result'),
      page.createListing({ batches: [batch], pickupArea: batch.pickupArea }),
      'Listing created and safety-checked. Continue in the command centre.');
  });
  on('add-batch', 'click', () => {
    const batch = gatherBatchForm();
    const existing = state.batches.map((b) => ({ ...b }));
    showResult($('listing-result'),
      page.createListing({ batches: [...existing, batch], pickupArea: batch.pickupArea }),
      'Batch added; the whole listing was safety-checked again.');
  });
  // Private form: Enter must never submit (a GET submit would put the exact
  // address and phone in the URL/history). preventDefault first, then the
  // same validated save as the button, with feedback in the aria-live region.
  const savePrivate = () => {
    const r = page.setPrivateDetails({ exactAddress: $('f-exact-address')?.value,
      phone: $('f-phone')?.value });
    const phoneEl = $('f-phone');
    if (phoneEl) {
      if (r.ok) phoneEl.removeAttribute('aria-invalid');
      else phoneEl.setAttribute('aria-invalid', 'true');
    }
    showResult($('private-result'), r, r.cleared
      ? 'Private details cleared from this page.'
      : 'Private details saved on this page only — never sent to agents, peers, or the URL.');
    if (!r.ok) phoneEl?.focus?.();
  };
  const privateForm = $('private-form');
  if (privateForm) privateForm.addEventListener('submit', (e) => {
    e.preventDefault();
    savePrivate();
  });
  on('save-private', 'click', savePrivate);

  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const text = btn.getAttribute('data-copy');
      try { await navigator.clipboard.writeText(text); announce('Prompt copied. Paste it into the assistant chat.'); }
      catch { announce(`Copy this prompt: ${text}`); }
    });
  });

  // Prefill private form + sensible simulation times (page only).
  if ($('f-exact-address')) $('f-exact-address').value = privateDetails.exactAddress;
  if ($('f-phone')) $('f-phone').value = privateDetails.phone;
  const local = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const now = Date.now();
  const defaults = { 'f-prepared': now - 30 * 60000, 'f-collection': now + 90 * 60000,
    'f-safeuse': now + 4 * 3600000 };
  for (const [id, t] of Object.entries(defaults)) {
    if ($(id) && !$(id).value) $(id).value = local(new Date(t));
  }
  const resNgo = $('res-ngo');
  if (resNgo && !resNgo.options.length) {
    resNgo.innerHTML = [NGO_ALPHA, NGO_BETA].filter(Boolean).map((n) =>
      `<option value="${esc(n.id)}">${esc(ngoLabel(n.id))}</option>`).join('');
  }
  if ($('catalog-note') && BATCH_CATALOG) {
    const names = (Array.isArray(BATCH_CATALOG) ? BATCH_CATALOG : Object.values(BATCH_CATALOG))
      .map((c) => c?.foodName || c?.name).filter(Boolean);
    if (names.length) $('catalog-note').textContent =
      `Sample catalog examples: ${names.join(', ')}. Synthetic data only.`;
  }
}

function init() {
  if (typeof document === 'undefined') return;
  bind();
  renderAll();
  setInterval(updateCountdowns, 1000);
  if ($('peer-discovery')) runDiscovery();
  if ($('explorer')) renderExplorer($('explorer'));
  globalThis.addEventListener?.('storage', (e) => {
    if (e.key !== STATE_KEY) return;
    try {
      const saved = JSON.parse(e.newValue || 'null');
      if (saved && Array.isArray(saved.batches)) {
        state = { ...freshState(), ...saved };
        lastMapSig = '';
        renderAll();
      }
    } catch { /* ignore malformed cross-page state */ }
  });
}
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}
