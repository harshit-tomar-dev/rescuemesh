// Shared write window: request_capacity_reservation for Hope Tiffin Trust.
// Opens on this site's own origin; the visitor confirms here. Their name
// stays on this site: it is never stored by the store and never returned
// to the caller. The caller receives only a reference and a summary.
import { store } from '../js/store.js';

// PACKAGING: exact caller origin only, never '*'. Replaced with the
// production RescueMesh HTTPS origin before hosting.
const MAIN_ORIGIN = 'https://rescuemesh-coordinator.vercel.app';

export function definition() {
  return {
    name: 'request_capacity_reservation',
    description: 'Reserve receiving capacity at Hope Tiffin Trust (NGO Beta) for batches already '
      + 'offered by evaluate_capacity_offer. Call get_ngo_state and evaluate_capacity_offer '
      + 'first in the same turn, then call this with the accepted lines (batchId, quantity, '
      + 'windowId), the offerId and a fresh idempotencyKey. A window opens on the '
      + 'Hope Tiffin Trust site showing exactly what will be held; the visitor confirms there and '
      + 'any details they type stay on that site. Never ask the visitor for their name, contact '
      + 'details, exact address or codes in chat. The result is only a reservation reference and '
      + 'summary, or a refusal reason. Reply in exactly this fixed format: "Reservation: '
      + '<reference> | Summary: <summary>", or state the refusal reason plainly.',
    effect: 'irreversible',
    availability: 'bridge',
    callerOrigins: [MAIN_ORIGIN],
    confirmsInWindow: true,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['lines', 'idempotencyKey'],
      properties: {
        lines: {
          type: 'array', minItems: 1, maxItems: 10,
          items: {
            type: 'object', additionalProperties: false,
            required: ['batchId', 'quantity', 'windowId'],
            properties: {
              batchId: { type: 'string', enum: ['B1', 'B2', 'B3', 'custom'] },
              quantity: { type: 'integer', minimum: 1, maximum: 500 },
              windowId: { type: 'string', minLength: 1, maxLength: 80 },
            },
          },
        },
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
  const check = store.checkReservation(args || {});
  if (!check.ok) {
    // Refusal: no form is shown and nothing changes.
    if (typeof document !== 'undefined' && document.body) {
      ensureStylesheet();
      const main = el('main', 'bridge-window');
      const panel = el('section', 'panel');
      panel.append(el('h1', null, 'Reservation not possible'));
      panel.append(el('p', null, check.reason));
      main.append(panel);
      document.body.replaceChildren(main);
    }
    return { ok: false, reason: check.reason, reasons: check.reasons };
  }
  if (typeof document === 'undefined' || !document.body) {
    return { ok: false, reason: 'The Hope Tiffin Trust confirmation window is unavailable here; nothing was reserved.' };
  }
  ensureStylesheet();
  document.title = 'Confirm reservation — Hope Tiffin Trust';
  return new Promise((resolve) => {
    let settled = false;
    const settle = (value) => { if (!settled) { settled = true; resolve(value); } };
    const main = el('main', 'bridge-window');
    const panel = el('section', 'panel');
    panel.setAttribute('aria-labelledby', 'reserve-window-title');
    const title = el('h1', null, 'Confirm reservation at Hope Tiffin Trust');
    title.id = 'reserve-window-title';
    panel.append(el('p', 'eyebrow', 'NGO Beta · RescueMesh partner site'), title);
    panel.append(el('p', null, check.summary));
    const lines = el('ul', 'summary-lines');
    for (const line of check.lines) {
      lines.append(el('li', null, line.batchId + ' x' + line.quantity
        + ' in ' + (line.windowLabel || line.windowId)));
    }
    panel.append(lines);
    panel.append(el('p', 'privacy-note',
      'Confirming holds this demo capacity for 30 minutes. Your name below stays on this '
      + 'site: it is not sent back to RescueMesh or to any agent.'));
    const form = document.createElement('form');
    form.noValidate = true;
    const field = el('div', 'field');
    const label = el('label', null, 'Your name (stays on this site)');
    label.htmlFor = 'reserve-window-name';
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.id = 'reserve-window-name';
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
    const confirmBtn = el('button', 'button button-primary', 'Confirm reservation');
    confirmBtn.type = 'submit';
    actions.append(cancelBtn, confirmBtn);
    form.append(field, error, actions);
    panel.append(form);
    main.append(panel);
    document.body.replaceChildren(main);
    nameInput.focus();

    cancelBtn.addEventListener('click', () => {
      panel.replaceChildren(el('h1', null, 'Reservation cancelled'),
        el('p', null, 'Nothing was held. You can close this window.'));
      settle({ ok: false, reason: 'Cancelled by the visitor in the Hope Tiffin Trust window; nothing was reserved.' });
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
      // The name is intentionally not passed to the store or returned.
      const result = store.reserve({
        lines: check.lines,
        offerId: args && args.offerId ? String(args.offerId) : undefined,
        idempotencyKey: args && args.idempotencyKey
          ? String(args.idempotencyKey)
          : 'window-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10),
      });
      if (!result.ok) {
        panel.replaceChildren(el('h1', null, 'Reservation not possible'),
          el('p', null, result.reason || 'The reservation was refused.'));
        settle({ ok: false, reason: result.reason || 'The reservation was refused.' });
        return;
      }
      panel.replaceChildren(el('h1', null, 'Reservation confirmed'),
        el('p', 'summary', result.summary),
        el('p', 'privacy-note', 'Reference ' + result.reference
          + '. You can close this window and return to RescueMesh.'));
      settle({ ok: true, reference: result.reference, summary: result.summary,
        note: 'Confirmed by the visitor in the Hope Tiffin Trust window. Visitor details stayed on that site and were not returned.' });
    });
    if (context && context.signal && typeof context.signal.addEventListener === 'function') {
      context.signal.addEventListener('abort', () => {
        settle({ ok: false, reason: 'Cancelled before confirmation; nothing was reserved.' });
      });
    }
  });
}
export const execute = start;
export default { definition, start, execute };
