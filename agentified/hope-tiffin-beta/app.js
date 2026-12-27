// Hope Tiffin Trust (NGO Beta) page app. Buttons/forms call the same App.page
// methods the site actions wrap. DOM access is guarded so importing this
// module outside a browser is safe.
import { store } from './js/store.js';
import { BATCH_CATALOG, DEMO_LABEL, PEERS } from './js/demo-data.js';

// PACKAGING: local peer origins. The packaging script replaces these with the
// production HTTPS origins (and rebuilds generated files) before hosting.
const MAIN_ORIGIN = 'https://rescuemesh-coordinator.vercel.app';
function peerOrigin(key, fallback) {
  const ids = { main: 'rescuemesh-main', alpha: 'seva-kitchen-alpha',
    beta: 'hope-tiffin-beta', riders: 'swiftseva-riders' };
  const raw = Array.isArray(PEERS)
    ? PEERS.find((p) => p && (p.id === ids[key] || p.id === key))
    : PEERS && PEERS[key];
  const value = typeof raw === 'string' ? raw
    : raw && (raw.localOrigin || raw.origin || raw.pageUrl || raw.url || raw.href);
  return typeof value === 'string' && value ? value.replace(/\/$/, '') : fallback;
}
const PEER_LINKS = {
  main: MAIN_ORIGIN,
  alpha: peerOrigin('alpha', 'https://seva-kitchen-alpha.vercel.app'),
  beta: peerOrigin('beta', 'https://hope-tiffin-beta.vercel.app'),
  riders: peerOrigin('riders', 'https://swiftseva-riders.vercel.app'),
};
const SITE_KEY = 'beta';
const HAS_RECOVERY_WINDOW = false;

function pageLink() {
  if (typeof location !== 'undefined' && /^https?:$/.test(location.protocol)) return location.origin + '/';
  return PEER_LINKS[SITE_KEY] + '/';
}
function getState() {
  return { ...store.getPublicState(), pageLink: pageLink(), pageUrl: pageLink(),
    mainLink: PEER_LINKS.main + '/', peerLinks: { ...PEER_LINKS } };
}
export const App = {
  page: {
    getState,
    getNgoState: getState,
    evaluateCapacityOffer: (request) => store.evaluateOffer(request || {}),
    evaluateOffer: (request) => store.evaluateOffer(request || {}),
    updateCapacity: (input) => store.updateCapacity(input || {}),
    setWithdrawn: (withdrawn) => store.setWithdrawn(withdrawn),
    checkReservation: (input) => store.checkReservation(input || {}),
    reserveCapacity: (input) => store.reserve(input || {}),
    reserve: (input) => store.reserve(input || {}),
    resetDemoState: () => store.reset(),
    reset: () => store.reset(),
  },
};
export { MAIN_ORIGIN, PEER_LINKS };
export default App;

// ---------- preset batches (Operation Evening Harvest) ----------
const FALLBACK_BATCHES = [
  { batchId: 'B1', quantity: 25, allergens: ['milk', 'wheat'], vegetarian: true, vegan: false, category: 'standard-veg' },
  { batchId: 'B2', quantity: 10, allergens: [], vegetarian: true, vegan: false, category: 'dairy-free-veg' },
  { batchId: 'B3', quantity: 5, allergens: ['sesame'], vegetarian: true, vegan: true, category: 'veg' },
];
function presetBatches() {
  let raw = [];
  if (Array.isArray(BATCH_CATALOG)) raw = BATCH_CATALOG;
  else if (BATCH_CATALOG && typeof BATCH_CATALOG === 'object') {
    raw = Object.entries(BATCH_CATALOG).map(([batchId, v]) => ({ batchId, ...(v || {}) }));
  }
  const byId = new Map(raw.filter((b) => b && typeof b === 'object')
    .map((b) => [String(b.batchId || b.id || ''), b]));
  return FALLBACK_BATCHES.map((fallback) => {
    const found = byId.get(fallback.batchId) || {};
    return {
      batchId: fallback.batchId,
      quantity: Number(found.quantity ?? found.quantityMeals ?? found.meals ?? fallback.quantity) || fallback.quantity,
      allergens: Array.isArray(found.allergens) ? found.allergens.map(String) : fallback.allergens,
      vegetarian: found.vegetarian !== false,
      vegan: Boolean(found.vegan ?? fallback.vegan),
      category: String(found.category || fallback.category),
      label: String(found.label || found.name || fallback.batchId),
    };
  });
}

// ---------- DOM (browser only) ----------
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}
function setText(id, text) { const n = document.getElementById(id); if (n) n.textContent = text; }
let lastOffer = null;
let pendingReservation = null;

function renderState() {
  const state = getState();
  setText('capacity-available', String(state.capacity.immediateAvailable));
  setText('capacity-total', state.capacity.total + ' meals');
  setText('capacity-reserved', state.capacity.reserved + ' meals');
  setText('capacity-recovery', state.capacity.recoveryAvailable + ' meals');
  setText('demo-label', DEMO_LABEL);
  setText('demo-label-2', DEMO_LABEL);
  const chip = document.getElementById('status-chip');
  if (chip) {
    chip.textContent = state.withdrawn ? 'Withdrawn — not accepting' : 'Open for receiving';
    chip.classList.toggle('is-withdrawn', state.withdrawn);
  }
  const dot = document.getElementById('live-dot');
  if (dot) dot.classList.toggle('is-off', state.withdrawn);
  const banner = document.getElementById('withdrawn-banner');
  if (banner) banner.hidden = !state.withdrawn;
  const fill = document.getElementById('capacity-fill');
  if (fill && state.capacity.total > 0) {
    fill.style.width = Math.round((state.capacity.reserved / state.capacity.total) * 100) + '%';
  }
  const toggle = document.getElementById('withdrawn-toggle');
  if (toggle) toggle.checked = state.withdrawn;
  // windows
  const windowsList = document.getElementById('windows-list');
  if (windowsList) {
    windowsList.replaceChildren(...state.windows.map((w) => {
      const li = el('li', 'window-item');
      li.append(el('h3', null, w.label + (w.recoveryOnly ? ' (recovery window)' : '')));
      li.append(el('p', 'meta', w.available + ' of ' + w.capacity + ' meals of room left'
        + (w.reserved ? ' (' + w.reserved + ' reserved)' : '')
        + (w.timeLabel ? ' · ' + w.timeLabel : '')
        + (w.recoveryOnly ? ' · Opens only on a recovery re-ask after another kitchen withdraws.' : '')));
      return li;
    }));
  }
  // acceptance / restrictions / storage chips
  const fillChips = (id, items, className, emptyText) => {
    const list = document.getElementById(id);
    if (!list) return;
    list.replaceChildren(...(items.length
      ? items.map((item) => el('li', className, item))
      : [el('li', className, emptyText)]));
  };
  const acceptance = [];
  if (state.acceptance.vegetarianOnly) acceptance.push('Vegetarian only');
  if (state.acceptance.dairyFree) acceptance.push('Dairy-free');
  acceptance.push(...state.acceptance.acceptedCategories, ...state.acceptance.acceptedDietary);
  fillChips('acceptance-list', [...new Set(acceptance)], null, 'See capacity board');
  fillChips('restrictions-list',
    state.allergenRestrictions.map((a) => 'No ' + a), 'is-restriction',
    'No allergen restrictions declared');
  fillChips('storage-list', state.storageFacilities, null, 'Storage details on request');
  // reserve window select + capacity form
  const select = document.getElementById('reserve-window');
  if (select) {
    const current = select.value;
    select.replaceChildren(...state.windows.map((w) => {
      const option = el('option', null, w.label + ' — ' + w.available + ' meals of room');
      option.value = w.id;
      return option;
    }));
    if (current) select.value = current;
  }
  const capacityFields = document.getElementById('capacity-fields');
  if (capacityFields) {
    capacityFields.replaceChildren(...state.windows.map((w) => {
      const field = el('div', 'field');
      const label = el('label', null, w.label + ' capacity (meals)');
      label.htmlFor = 'capacity-' + w.id;
      const input = document.createElement('input');
      input.type = 'number'; input.min = '0'; input.max = '500'; input.step = '1';
      input.id = 'capacity-' + w.id; input.value = String(w.capacity);
      input.dataset.windowId = w.id;
      field.append(label, input);
      return field;
    }));
  }
  // reservations
  const list = document.getElementById('reservations-list');
  if (list) {
    if (!state.reservations.length) {
      list.replaceChildren(el('li', 'reservation-item', 'No active simulated reservations right now.'));
    } else {
      list.replaceChildren(...state.reservations.map((r) => {
        const li = el('li', 'reservation-item');
        li.append(el('h3', null, r.reference + ' — ' + r.totalMeals + ' meals'));
        li.append(el('p', 'meta', r.lines.map((l) => l.batchId + ' x' + l.quantity
          + ' in ' + (l.windowLabel || l.windowId)).join('; ')
          + ' · expires ' + r.expiresAtHuman));
        return li;
      }));
    }
  }
  for (const link of document.querySelectorAll('[data-main-link]')) link.href = PEER_LINKS.main + '/';
  return state;
}

function renderOffer(offer) {
  lastOffer = offer;
  const box = document.getElementById('evaluate-result');
  if (!box) return;
  box.className = 'result ' + (offer.ok ? 'is-ok' : 'is-error');
  box.replaceChildren();
  box.append(el('h3', null, offer.ok
    ? 'Offer: ' + offer.totalMeals + ' meals can be taken'
    : 'No meals can be taken from this request'));
  box.append(el('p', 'summary', offer.summary));
  if (offer.lines.length) {
    const ul = el('ul');
    for (const l of offer.lines) {
      ul.append(el('li', null, 'Accept ' + l.batchId + ' x' + l.quantity + ' in ' + (l.windowLabel || l.windowId)));
    }
    box.append(ul);
  }
  if (offer.rejections.length) {
    const ul = el('ul');
    for (const r of offer.rejections) {
      ul.append(el('li', null, 'Reject ' + r.batchId + ': ' + r.reasons.join(' ')));
    }
    box.append(ul);
  }
  const reserveBtn = document.getElementById('reserve-accepted-btn');
  if (reserveBtn) reserveBtn.disabled = !offer.lines.length;
}
function readEvaluateRequest() {
  const batches = presetBatches().map((batch) => {
    const input = document.querySelector('[data-batch-qty="' + batch.batchId + '"]');
    const quantity = input ? Math.trunc(Number(input.value)) : batch.quantity;
    return { ...batch, quantity };
  }).filter((b) => b.quantity > 0);
  const area = document.getElementById('pickup-area');
  const deadline = document.getElementById('collection-deadline');
  const second = document.getElementById('include-second-window');
  return {
    batches,
    pickupArea: area ? area.value.trim() : 'Indiranagar',
    collectionDeadline: deadline && deadline.value ? new Date(deadline.value).toISOString() : null,
    includeSecondWindow: Boolean(second && second.checked),
  };
}
function runEvaluation() {
  renderOffer(App.page.evaluateCapacityOffer(readEvaluateRequest()));
}
function showReserveResult(result) {
  const box = document.getElementById('reserve-result');
  if (!box) return;
  box.className = 'result ' + (result.ok ? 'is-ok' : 'is-error');
  box.replaceChildren(el('p', 'summary', result.ok ? result.summary : (result.reason || 'Reservation refused.')));
  if (result.ok && result.note) box.append(el('p', 'meta', result.note));
}
function openConfirm(input, checkSummary) {
  pendingReservation = input;
  const dialog = document.getElementById('confirm-dialog');
  const details = document.getElementById('confirm-details');
  if (!dialog || !details) { // no dialog support: still confirm explicitly via result area
    showReserveResult({ ok: false, reason: 'Confirmation dialog unavailable in this browser; nothing was reserved.' });
    return;
  }
  details.replaceChildren();
  const rows = [['Reservation', checkSummary],
    ['Lines', input.lines.map((l) => l.batchId + ' x' + l.quantity + ' in ' + (l.windowLabel || l.windowId)).join('; ')],
    ['Hold expires', '30 minutes after confirmation']];
  for (const [term, value] of rows) {
    const div = el('div');
    div.append(el('dt', null, term), el('dd', null, value));
    details.append(div);
  }
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
  const confirmBtn = document.getElementById('confirm-reserve-button');
  const safeBtn = dialog.querySelector('.button-ghost, [data-close], .btn.secondary') || confirmBtn;
  if (safeBtn) safeBtn.focus(); // never land keyboard focus on the commit action
}
function reviewReservation(input) {
  const check = App.page.checkReservation(input);
  if (!check.ok) { showReserveResult(check); return; }
  openConfirm({ ...input, lines: check.lines }, check.summary);
}
function newIdempotencyKey() {
  return 'page-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

function initPage() {
  if (!document.getElementById('evaluate-form')) return;
  renderState();
  // preset batch table
  const tbody = document.getElementById('preset-batches');
  if (tbody) {
    tbody.replaceChildren(...presetBatches().map((batch) => {
      const tr = document.createElement('tr');
      const nameCell = el('td', null, batch.batchId + ' — ' + batch.category);
      const allergenCell = el('td', null, batch.allergens.length ? batch.allergens.join(', ') : 'none declared');
      const qtyCell = document.createElement('td');
      const label = el('label', null, batch.batchId + ' meals');
      label.htmlFor = 'qty-' + batch.batchId;
      label.className = 'meta';
      const input = document.createElement('input');
      input.type = 'number'; input.min = '0'; input.max = '500'; input.step = '1';
      input.id = 'qty-' + batch.batchId; input.value = String(batch.quantity);
      input.dataset.batchQty = batch.batchId;
      qtyCell.append(label, input);
      tr.append(nameCell, allergenCell, qtyCell);
      return tr;
    }));
  }
  const deadline = document.getElementById('collection-deadline');
  if (deadline && !deadline.value) {
    const when = new Date(Date.now() + 2 * 3600000);
    deadline.value = new Date(when.getTime() - when.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }
  document.getElementById('evaluate-form').addEventListener('submit', (event) => {
    event.preventDefault(); runEvaluation();
  });
  const reserveAccepted = document.getElementById('reserve-accepted-btn');
  if (reserveAccepted) reserveAccepted.addEventListener('click', () => {
    if (!lastOffer || !lastOffer.lines.length) return;
    reviewReservation({ lines: lastOffer.lines, offerId: lastOffer.offerId,
      idempotencyKey: newIdempotencyKey() });
  });
  const reserveForm = document.getElementById('reserve-form');
  if (reserveForm) reserveForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const batch = document.getElementById('reserve-batch');
    const qty = document.getElementById('reserve-quantity');
    const win = document.getElementById('reserve-window');
    reviewReservation({
      lines: [{ batchId: batch ? batch.value : 'custom',
        quantity: qty ? Math.trunc(Number(qty.value)) : 0,
        windowId: win ? win.value : null }],
      idempotencyKey: newIdempotencyKey(),
    });
  });
  const confirmBtn = document.getElementById('confirm-reserve-button');
  if (confirmBtn) confirmBtn.addEventListener('click', (event) => {
    event.preventDefault();
    const dialog = document.getElementById('confirm-dialog');
    if (dialog && dialog.open) dialog.close();
    if (!pendingReservation) return;
    const result = App.page.reserveCapacity(pendingReservation);
    pendingReservation = null;
    showReserveResult(result);
    renderState(); runEvaluation();
  });
  const cancelBtn = document.getElementById('cancel-reserve-button');
  if (cancelBtn) cancelBtn.addEventListener('click', (event) => {
    event.preventDefault();
    pendingReservation = null;
    const dialog = document.getElementById('confirm-dialog');
    if (dialog && dialog.open) dialog.close();
    showReserveResult({ ok: false, reason: 'Reservation cancelled; nothing was held.' });
  });
  const toggle = document.getElementById('withdrawn-toggle');
  if (toggle) toggle.addEventListener('change', () => {
    App.page.updateCapacity({ withdrawn: toggle.checked });
    renderState(); runEvaluation();
  });
  const capacityForm = document.getElementById('capacity-form');
  if (capacityForm) capacityForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const windows = [...capacityForm.querySelectorAll('[data-window-id]')].map((input) => ({
      windowId: input.dataset.windowId, capacity: Math.trunc(Number(input.value)) }));
    const result = App.page.updateCapacity({ windows });
    const box = document.getElementById('capacity-result');
    if (box) {
      box.className = 'result ' + (result.ok ? 'is-ok' : 'is-error');
      box.replaceChildren(el('p', 'summary', result.ok ? 'Capacity board updated.' : result.reason));
    }
    renderState(); runEvaluation();
  });
  const resetBtn = document.getElementById('reset-btn');
  if (resetBtn) resetBtn.addEventListener('click', () => {
    App.page.resetDemoState();
    renderState(); runEvaluation();
    showReserveResult({ ok: true, summary: 'Simulation state reset to the published seed.' });
  });
  runEvaluation(); // preset Evening Harvest evaluation is visible on load
}
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initPage);
  else initPage();
}
