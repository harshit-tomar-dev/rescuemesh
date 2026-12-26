// Shared write window: request_transport_assignment for SwiftSeva Riders.
// Opens on this site's own origin; the visitor confirms here. Their name
// stays on this site: it is never stored by the store and never returned
// to the caller. The caller receives only a reference and a summary.
import { store } from '../js/store.js';

// PACKAGING: exact caller origin only, never '*'. Replaced with the
// production RescueMesh HTTPS origin before hosting.
const MAIN_ORIGIN = 'https://rescuemesh-coordinator.vercel.app';

export function definition() {
  return {
    name: 'request_transport_assignment',
    description: 'Assign a SwiftSeva volunteer rider already offered by '
      + 'evaluate_transport_offer. Call get_transport_state and evaluate_transport_offer first '
      + 'in the same turn, then call this with the offered volunteerId, meal count, pickup area '
      + '(area only, never an exact address), destination area names and a fresh '
      + 'idempotencyKey. A window opens on the SwiftSeva Riders site showing exactly who will '
      + 'be assigned; the visitor confirms there and any details they type stay on that site. '
      + 'Never ask the visitor for their name, contact details, exact address or codes in chat. '
      + 'The result is only an assignment reference and summary, or a refusal reason. Reply in '
      + 'exactly this fixed format: "Assignment: <reference> | Summary: <summary>", or state '
      + 'the refusal reason plainly.',
    effect: 'irreversible',
    availability: 'bridge',
    callerOrigins: [MAIN_ORIGIN],
    confirmsInWindow: true,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['volunteerId', 'meals', 'idempotencyKey'],
      properties: {
        volunteerId: { type: 'string', enum: ['aarav', 'meera', 'rohan', 'sana'] },
        meals: { type: 'integer', minimum: 1, maximum: 500 },
        pickupArea: { type: 'string', minLength: 1, maxLength: 80 },
        needsInsulated: { type: 'boolean' },
        destinationAreas: { type: 'array', maxItems: 5,
          items: { type: 'string', minLength: 1, maxLength: 80 } },
        offerId: { type: 'string', maxLength: 120 },
        idempotencyKey: { type: 'string', minLength: 1, maxLength: 120 },
      },
    },
  };
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}
function ensureStylesheet() {
  if (document.querySelector('link[href$="styles.css"]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = '../styles.css';
  document.head.append(link);
}

export async function start(args = {}, context = {}) {
  const check = store.checkAssignment(args || {});
  if (!check.ok) {
    if (typeof document !== 'undefined' && document.body) {
      ensureStylesheet();
      const main = el('main', 'bridge-window');
      const panel = el('section', 'panel');
      panel.append(el('h1', null, 'Assignment not possible'));
      panel.append(el('p', null, check.reason));
      main.append(panel);
      document.body.replaceChildren(main);
    }
    return { ok: false, reason: check.reason, reasons: check.reasons };
  }
  if (typeof document === 'undefined' || !document.body) {
    return { ok: false, reason: 'The SwiftSeva confirmation window is unavailable here; nobody was assigned.' };
  }
  ensureStylesheet();
  document.title = 'Confirm rider assignment — SwiftSeva Riders';
  return new Promise((resolve) => {
    let settled = false;
    const settle = (value) => { if (!settled) { settled = true; resolve(value); } };
    const main = el('main', 'bridge-window');
    const panel = el('section', 'panel');
    panel.setAttribute('aria-labelledby', 'assign-window-title');
    const title = el('h1', null, 'Confirm rider assignment');
    title.id = 'assign-window-title';
    panel.append(el('p', 'eyebrow', 'Volunteer Transport · RescueMesh partner site'), title);
    panel.append(el('p', null, check.summary));
    const lines = el('ul', 'summary-lines');
    lines.append(el('li', null, check.firstName + ' · ' + check.vehicleType
      + ' · carries ' + check.capacityMeals + ' meals'
      + (check.insulatedBox ? ' · insulated box' : ' · no insulated box')));
    lines.append(el('li', null, check.meals + ' meals from ' + (check.pickupArea || 'the pickup area')
      + (check.destinationAreas.length ? ' for ' + check.destinationAreas.join(', ') : '')));
    panel.append(lines);
    panel.append(el('p', 'privacy-note',
      'Confirming assigns this demo rider. Your name below stays on this site: it is not '
      + 'sent back to RescueMesh or to any agent. Exact pickup addresses are never collected here.'));
    const form = document.createElement('form');
    form.noValidate = true;
    const field = el('div', 'field');
    const label = el('label', null, 'Your name (stays on this site)');
    label.htmlFor = 'assign-window-name';
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.id = 'assign-window-name';
    nameInput.name = 'name';
    nameInput.autocomplete = 'name';
    nameInput.required = true;
    nameInput.maxLength = 80;
    field.append(label, nameInput);
    const error = el('p', 'window-error');
    error.setAttribute('role', 'alert');
    const actions = el('div', 'dialog-actions');
    const cancelBtn = el('button', 'button button-ghost', 'Cancel');
    cancelBtn.type = 'button';
    const confirmBtn = el('button', 'button button-primary', 'Confirm assignment');
    confirmBtn.type = 'submit';
    actions.append(cancelBtn, confirmBtn);
    form.append(field, error, actions);
    panel.append(form);
    main.append(panel);
    document.body.replaceChildren(main);
    nameInput.focus();

    cancelBtn.addEventListener('click', () => {
      panel.replaceChildren(el('h1', null, 'Assignment cancelled'),
        el('p', null, 'Nobody was assigned. You can close this window.'));
      settle({ ok: false, reason: 'Cancelled by the visitor in the SwiftSeva window; nobody was assigned.' });
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!nameInput.value.trim()) {
        error.textContent = 'Please enter your name to confirm. It stays on this site.';
        nameInput.focus();
        return;
      }
      confirmBtn.disabled = true;
      cancelBtn.disabled = true;
      const result = store.assign({
        volunteerId: check.volunteerId, meals: check.meals, pickupArea: check.pickupArea,
        needsInsulated: args && args.needsInsulated,
        destinationAreas: check.destinationAreas,
        offerId: args && args.offerId ? String(args.offerId) : undefined,
        idempotencyKey: args && args.idempotencyKey
          ? String(args.idempotencyKey)
          : 'window-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10),
      });
      if (!result.ok) {
        panel.replaceChildren(el('h1', null, 'Assignment not possible'),
          el('p', null, result.reason || 'The assignment was refused.'));
        settle({ ok: false, reason: result.reason || 'The assignment was refused.' });
        return;
      }
      panel.replaceChildren(el('h1', null, 'Rider assigned'),
        el('p', 'summary', result.summary),
        el('p', 'privacy-note', 'Reference ' + result.reference
          + '. You can close this window and return to RescueMesh.'));
      settle({ ok: true, reference: result.reference, summary: result.summary,
        note: 'Confirmed by the visitor in the SwiftSeva window. Visitor details stayed on that site and were not returned.' });
    });
    if (context && context.signal && typeof context.signal.addEventListener === 'function') {
      context.signal.addEventListener('abort', () => {
        settle({ ok: false, reason: 'Cancelled before confirmation; nobody was assigned.' });
      });
    }
  });
}
export const execute = start;
export default { definition, start, execute };
