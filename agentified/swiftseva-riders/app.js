// SwiftSeva Riders (Volunteer Transport) page app. Buttons/forms call the
// same App.page methods the site actions wrap. DOM access is guarded.
import { store } from './js/store.js';
import { DEMO_LABEL, PEERS } from './js/demo-data.js';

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
function pageLink() {
  if (typeof location !== 'undefined' && /^https?:$/.test(location.protocol)) return location.origin + '/';
  return PEER_LINKS.riders + '/';
}
function getState() {
  return { ...store.getPublicState(), pageLink: pageLink(), pageUrl: pageLink(),
    mainLink: PEER_LINKS.main + '/', peerLinks: { ...PEER_LINKS } };
}
export const App = {
  page: {
    getState,
    getTransportState: getState,
    evaluateTransportOffer: (request) => store.evaluateOffer(request || {}),
    evaluateOffer: (request) => store.evaluateOffer(request || {}),
    updateAvailability: (input) => store.updateAvailability(input || {}),
    checkAssignment: (input) => store.checkAssignment(input || {}),
    assignRider: (input) => store.assign(input || {}),
    assign: (input) => store.assign(input || {}),
    resetDemoState: () => store.reset(),
    reset: () => store.reset(),
  },
};
export { MAIN_ORIGIN, PEER_LINKS };
export default App;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}
function setText(id, text) { const n = document.getElementById(id); if (n) n.textContent = text; }
let lastOffer = null;
let pendingAssignment = null;

function renderState() {
  const state = getState();
  setText('available-count', String(state.availableCount));
  setText('roster-count', state.volunteers.length + ' riders');
  setText('assignment-count', state.assignmentsSummary.activeCount + ' active');
  setText('demo-label', DEMO_LABEL);
  setText('demo-label-2', DEMO_LABEL);
  const roster = document.getElementById('roster-list');
  if (roster) {
    roster.replaceChildren(...state.volunteers.map((v) => {
      const li = el('li', 'rider-card');
      const head = el('h3', null, v.firstName + (v.backup ? ' (backup)' : ''));
      const chip = el('span', 'status-chip' + (v.available && !v.assigned ? '' : ' is-unavailable'),
        v.assigned ? 'Assigned' : v.available ? 'Available' : 'Unavailable');
      head.append(document.createTextNode(' '), chip);
      li.append(head);
      li.append(el('p', 'meta', v.vehicleType + ' · carries ' + v.capacityMeals + ' meals · '
        + (v.insulatedBox ? 'insulated box' : 'no insulated box')
        + (v.etaMinutes != null ? ' · ETA ' + v.etaMinutes + ' min (demo estimate)' : '')
        + (v.serviceArea ? ' · ' + v.serviceArea : '')));
      const row = el('div', 'toggle-row');
      const input = document.createElement('input');
      input.type = 'checkbox'; input.id = 'avail-' + v.volunteerId; input.checked = v.available;
      input.dataset.volunteerId = v.volunteerId;
      input.setAttribute('aria-label', v.firstName + ' available');
      const label = el('label', null, 'Available for rescue pickups');
      label.htmlFor = input.id;
      input.addEventListener('change', () => {
        App.page.updateAvailability({ volunteerId: v.volunteerId, available: input.checked });
        renderState(); runEvaluation();
      });
      row.append(input, label);
      li.append(row);
      return li;
    }));
  }
  const select = document.getElementById('assign-volunteer');
  if (select) {
    const current = select.value;
    select.replaceChildren(...state.volunteers.map((v) => {
      const option = el('option', null, v.firstName + ' — ' + v.vehicleType + ', '
        + v.capacityMeals + ' meals' + (v.insulatedBox ? ', insulated' : ', no insulation')
        + (v.available ? '' : ' (unavailable)'));
      option.value = v.volunteerId;
      return option;
    }));
    if (current) select.value = current;
    else if (lastOffer && lastOffer.volunteerId) select.value = lastOffer.volunteerId;
  }
  const list = document.getElementById('assignments-list');
  if (list) {
    if (!state.assignments.length) {
      list.replaceChildren(el('li', 'reservation-item', 'No active simulated assignments right now.'));
    } else {
      list.replaceChildren(...state.assignments.map((a) => {
        const li = el('li', 'reservation-item');
        li.append(el('h3', null, a.reference + ' — ' + a.firstName + ', ' + a.meals + ' meals'));
        li.append(el('p', 'meta', 'Pickup area: ' + (a.pickupArea || 'not stated')
          + (a.destinationAreas.length ? ' · for ' + a.destinationAreas.join(', ') : '')
          + ' · expires ' + a.expiresAtHuman));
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
    ? 'Offer: ' + offer.firstName + ' can collect ' + offer.meals + ' meals'
    : 'No eligible rider for this pickup'));
  box.append(el('p', 'summary', offer.summary));
  if (offer.rejections.length) {
    const ul = el('ul');
    for (const r of offer.rejections) {
      ul.append(el('li', null, r.firstName + ' cannot: ' + r.reasons.join(' ')));
    }
    box.append(ul);
  }
  const assignBtn = document.getElementById('assign-offered-btn');
  if (assignBtn) assignBtn.disabled = !offer.ok;
  const select = document.getElementById('assign-volunteer');
  if (select && offer.volunteerId) select.value = offer.volunteerId;
}
function readEvaluateRequest() {
  const meals = document.getElementById('eval-meals');
  const area = document.getElementById('eval-pickup-area');
  const insulated = document.getElementById('eval-insulated');
  const destinations = document.getElementById('eval-destinations');
  return {
    meals: meals ? Math.trunc(Number(meals.value)) : 40,
    pickupArea: area ? area.value.trim() : 'Indiranagar',
    needsInsulated: insulated ? insulated.checked : true,
    destinationAreas: destinations
      ? destinations.value.split(',').map((s) => s.trim()).filter(Boolean) : [],
  };
}
function runEvaluation() {
  renderOffer(App.page.evaluateTransportOffer(readEvaluateRequest()));
}
function showAssignResult(result) {
  const box = document.getElementById('assign-result');
  if (!box) return;
  box.className = 'result ' + (result.ok ? 'is-ok' : 'is-error');
  box.replaceChildren(el('p', 'summary', result.ok ? result.summary : (result.reason || 'Assignment refused.')));
  if (result.ok && result.note) box.append(el('p', 'meta', result.note));
}
function openConfirm(input, check) {
  pendingAssignment = input;
  const dialog = document.getElementById('confirm-dialog');
  const details = document.getElementById('confirm-details');
  if (!dialog || !details) {
    showAssignResult({ ok: false, reason: 'Confirmation dialog unavailable in this browser; nobody was assigned.' });
    return;
  }
  details.replaceChildren();
  const rows = [['Assignment', check.summary],
    ['Rider', check.firstName + ' (' + check.vehicleType + ')'],
    ['Meals', String(check.meals)],
    ['Pickup area', check.pickupArea || 'not stated']];
  for (const [term, value] of rows) {
    const div = el('div');
    div.append(el('dt', null, term), el('dd', null, value));
    details.append(div);
  }
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
  const confirmBtn = document.getElementById('confirm-assign-button');
  const safeBtn = dialog.querySelector('.button-ghost, [data-close], .btn.secondary') || confirmBtn;
  if (safeBtn) safeBtn.focus(); // never land keyboard focus on the commit action
}
function reviewAssignment(input) {
  const check = App.page.checkAssignment(input);
  if (!check.ok) { showAssignResult(check); return; }
  openConfirm(input, check);
}
function newIdempotencyKey() {
  return 'page-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}
function initPage() {
  if (!document.getElementById('evaluate-form')) return;
  renderState();
  document.getElementById('evaluate-form').addEventListener('submit', (event) => {
    event.preventDefault(); runEvaluation();
  });
  const assignOffered = document.getElementById('assign-offered-btn');
  if (assignOffered) assignOffered.addEventListener('click', () => {
    if (!lastOffer || !lastOffer.ok) return;
    reviewAssignment({ volunteerId: lastOffer.volunteerId, meals: lastOffer.meals,
      pickupArea: lastOffer.pickupArea, needsInsulated: lastOffer.needsInsulated,
      destinationAreas: lastOffer.destinationAreas, offerId: lastOffer.offerId,
      idempotencyKey: newIdempotencyKey() });
  });
  const assignForm = document.getElementById('assign-form');
  if (assignForm) assignForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const volunteer = document.getElementById('assign-volunteer');
    const meals = document.getElementById('assign-meals');
    const area = document.getElementById('assign-pickup-area');
    const insulated = document.getElementById('assign-insulated');
    reviewAssignment({
      volunteerId: volunteer ? volunteer.value : null,
      meals: meals ? Math.trunc(Number(meals.value)) : 0,
      pickupArea: area ? area.value.trim() : '',
      needsInsulated: insulated ? insulated.checked : true,
      destinationAreas: readEvaluateRequest().destinationAreas,
      idempotencyKey: newIdempotencyKey(),
    });
  });
  const confirmBtn = document.getElementById('confirm-assign-button');
  if (confirmBtn) confirmBtn.addEventListener('click', (event) => {
    event.preventDefault();
    const dialog = document.getElementById('confirm-dialog');
    if (dialog && dialog.open) dialog.close();
    if (!pendingAssignment) return;
    const result = App.page.assignRider(pendingAssignment);
    pendingAssignment = null;
    showAssignResult(result);
    renderState(); runEvaluation();
  });
  const cancelBtn = document.getElementById('cancel-assign-button');
  if (cancelBtn) cancelBtn.addEventListener('click', (event) => {
    event.preventDefault();
    pendingAssignment = null;
    const dialog = document.getElementById('confirm-dialog');
    if (dialog && dialog.open) dialog.close();
    showAssignResult({ ok: false, reason: 'Assignment cancelled; nobody was assigned.' });
  });
  const resetBtn = document.getElementById('reset-btn');
  if (resetBtn) resetBtn.addEventListener('click', () => {
    App.page.resetDemoState();
    renderState(); runEvaluation();
    showAssignResult({ ok: true, summary: 'Simulation state reset to the published roster.' });
  });
  runEvaluation(); // preset Evening Harvest transport evaluation on load
}
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initPage);
  else initPage();
}
