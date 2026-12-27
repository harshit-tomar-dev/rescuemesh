// Read-only board over App.page. Its buttons only scroll or click existing controls.
// Phase 4: state-driven motion. Animations key ONLY to real transitions of
// (status, plan version, recovery event) read from App.page.getState() —
// never to the minute tick or to unrelated version bumps, and never dispatch
// or approve anything. Dynamic content is never hidden pre-reveal.
import { App } from './app.js';

const host = document.getElementById('meal-ledger');
const controls = document.querySelector('details.controls');
const stats = document.querySelector('.qty-row');
if (controls && stats) controls.append(stats);
host?.classList.add('board');
host?.removeAttribute('aria-live');
const COLOURS = { B1: '#00847C', B2: '#143755', B3: '#9470CF' };
const ALPHA = 'seva-kitchen-alpha';
const BETA = 'hope-tiffin-beta';
const STATUS_WORD = {
  idle: 'No operation yet', 'listing-ready': 'Listing ready',
  'safety-refused': 'Safety gate refused', 'offers-recorded': 'Offers recorded',
  'awaiting-approval': 'Awaiting your approval',
  'recovery-needed': 'Rescue Recovery needed',
  dispatched: 'Dispatched (simulation)', completed: 'Completed (simulation acknowledgement)',
};
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

let last = '';            // render signature (version+status); time handled in place
let prevKey = null;       // transition key of previous render
let prevStatus = null;
let prevPlanVersion = 0;
let prevCounts = null;    // {total, committed, open} for counter transitions

function el(tag, cls, ...kids) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  node.append(...kids);
  return node;
}
const sum = (lines) => lines.reduce((s, l) => s + l.quantity, 0);

// anim: 'in' (staggered entrance) | 'lost' (one pulse, then disconnected) |
// 'moved' (replanned cells settle into Seva window 2) | null (static)
function cells(lines, { lost = false, anim = null } = {}) {
  const box = el('div', 'cells');
  box.setAttribute('aria-hidden', 'true');
  let i = 0;
  for (const l of lines) {
    for (let n = 0; n < l.quantity; n += 1, i += 1) {
      const c = el('i', lost ? 'lost' : '');
      c.style.setProperty('--c', COLOURS[l.batchId] || '#245C7A');
      if (anim && !reduced()) {
        c.classList.add(`cell-${anim}`);
        c.style.setProperty('--d', `${Math.min(i, 40) * 18}ms`);
      }
      box.append(c);
    }
  }
  return box;
}
const tile = (title, text, ...kids) => el('div', 'tile', el('h3', '', title), el('p', '', text), ...kids);
const list = (items) => el('ul', '', ...items.map((t) => el('li', '', t)));
function button(label, action, fkey) {
  const b = el('button', 'btn', label);
  b.type = 'button';
  if (fkey) b.dataset.fkey = fkey;
  b.addEventListener('click', action);
  return b;
}
const goApproval = () => document.getElementById('approval-heading')?.scrollIntoView();
function timeLeft(batches) {
  const ends = batches.map((b) => new Date(b.collectionDeadline).getTime()).filter(Number.isFinite);
  if (!ends.length) return '–';
  const mins = Math.max(0, Math.floor((Math.min(...ends) - Date.now()) / 60000));
  return `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}`;
}

// Counter tile: counts between real values only on a state transition.
function stat(n, label, prev, animate, key) {
  const num = el('span', 'num', String(n));
  if (key) num.dataset.stat = key;
  if (animate && prev !== null && prev !== n && !reduced()) {
    num.classList.add('num-tick');
    const from = prev; const t0 = performance.now(); const dur = 620;
    const step = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      num.textContent = String(Math.round(from + (n - from) * (1 - (1 - p) ** 3)));
      if (p < 1 && num.isConnected) requestAnimationFrame(step);
      else num.textContent = String(n);
    };
    num.textContent = String(from);
    requestAnimationFrame(step);
  }
  return el('div', 'tile', num, label);
}

// Expandable partner details (native <details>, keyboard-safe) with the real
// compatibility score from plan.scores, when the plan carries one.
function partnerDetails(key, lines, batches, score, note, animate) {
  const d = el('details', 'partner-details');
  d.dataset.partner = key;
  const summary = el('summary', '', 'Partner details');
  summary.dataset.fkey = `details-${key}`;
  d.append(summary);
  const name = (id) => batches.find((b) => b.batchId === id)?.foodName || id;
  if (lines.length) {
    d.append(list(lines.map((l) => `${l.quantity} meals · ${l.batchId} ${name(l.batchId)}`)));
  } else if (note) {
    d.append(el('p', 'small muted', note));
  }
  if (score && Number.isFinite(Number(score.score))) {
    const value = Math.max(0, Math.min(100, Number(score.score)));
    const bar = el('div', 'compat-bar');
    bar.setAttribute('aria-hidden', 'true');
    const fill = el('i', animate && !reduced() ? 'compat-in' : '');
    fill.style.setProperty('--w', `${value}%`);
    bar.append(fill);
    d.append(el('p', 'small compat-label',
      `Compatibility ${score.score}${score.blockers?.length ? ' · blocked by a hard constraint' : ''}`), bar);
  }
  return d;
}

function route(names, { broken = false, replanned = false, animate = false } = {}) {
  const box = tile('Route', 'Estimate only, no live tracking');
  const pathCls = `route-path${broken ? ' disconnected' : ''}${replanned ? ' replanned' : ''}` +
    `${animate && !reduced() ? ' draw' : ''}`;
  box.insertAdjacentHTML('beforeend',
    `<svg viewBox="0 0 300 120" aria-hidden="true">` +
    `<path class="${pathCls}" pathLength="100" d="M30 90C100 90 140 30 270 30" fill="none" ` +
    `stroke-width="4" stroke-linecap="round"/>` +
    `<circle cx="30" cy="90" r="11" fill="#00847C"/>` +
    `<circle class="route-node${broken ? ' disconnected' : ''}" cx="270" cy="30" r="11"/></svg>`);
  box.append(el('p', '', broken
    ? 'Route blocked — recalculate before anything moves'
    : names.length ? `Pickup → ${names.join(' and ')}` : 'No destination yet'));
  return box;
}

function setApprovalHighlight(on) {
  const section = document.getElementById('approval-heading')?.closest('section');
  section?.classList.toggle('awaiting-approval', on);
}
function setMapState(broken, replanned) {
  const map = document.getElementById('route-map');
  map?.classList.toggle('recovery-route', broken);
  map?.classList.toggle('replanned-route', replanned && !broken);
}

function render() {
  if (!host) return;
  const s = App.page.getState();
  const batches = s.batches || [];
  const left = timeLeft(batches);
  const sig = JSON.stringify([s.version, s.status]);
  if (sig === last) {
    // Minute tick only: update the clock in place; never re-render or animate.
    const clock = host.querySelector('[data-stat="time"]');
    if (clock && clock.textContent !== left) clock.textContent = left;
    return;
  }
  last = sig;

  const plan = s.plan;
  const planVersion = plan?.version || 0;
  const key = [s.status, planVersion, s.recovery?.event || ''].join('|');
  const transition = prevKey !== null && key !== prevKey;
  const planCreated = transition && planVersion > 0 && prevPlanVersion === 0;
  const replanned = transition && planVersion > prevPlanVersion && prevPlanVersion > 0;
  const enteredRecovery = transition && s.status === 'recovery-needed' && prevStatus !== 'recovery-needed';

  // Preserve open partner details + focus across the board re-render.
  const openPartners = new Set([...host.querySelectorAll('details.partner-details[open]')]
    .map((d) => d.dataset.partner));
  const focusKey = host.contains(document.activeElement)
    ? document.activeElement.dataset?.fkey : null;

  if (!batches.length) {
    setApprovalHighlight(false); setMapState(false, false);
    host.replaceChildren(el('div', 'banner', el('div', '', el('h2', '', 'No surplus listed yet'),
      el('p', '', 'Start a rescue, or list food in the restaurant portal.')),
    button('Start a rescue', () => document.getElementById('start-demo')?.click(), 'run-demo')));
    prevKey = key; prevStatus = s.status; prevPlanVersion = planVersion; prevCounts = null;
    return;
  }
  const lines = plan?.lines || [];
  const broken = s.status === 'recovery-needed';
  const done = s.status === 'dispatched' || s.status === 'completed';
  const withdrew = s.recovery?.event === 'beta-withdrawn';
  const movedIds = new Set(withdrew ? (s.recovery.unmet || []).map((u) => u.batchId) : []);
  const moved = broken ? [] : lines.filter((l) => l.ngoId === ALPHA && movedIds.has(l.batchId));
  const alpha = lines.filter((l) => l.ngoId === ALPHA && !moved.includes(l));
  const beta = lines.filter((l) => l.ngoId === BETA);
  const total = sum(batches.map((b) => ({ quantity: b.quantityMeals })));
  const committed = !plan ? 0 : broken && withdrew ? sum(alpha) : sum(lines);
  const open = total - committed;
  const scoreFor = (ngoId) => (plan?.scores || []).find((x) => x.subjectId === ngoId);
  const awaitingFresh = Boolean(withdrew && moved.length && s.status === 'awaiting-approval');

  const title = broken ? (withdrew ? `Hope Tiffin withdrew. ${open} meals need a new home.` : 'The rider is unavailable.')
    : done ? 'Dispatched (simulation)' : plan ? `Plan ${plan.version} is ready for your review` : 'Waiting for kitchen offers';
  const note = broken ? 'The old plan is blocked. Recalculate, then approve before anything is dispatched.'
    : done ? 'No real food moves.'
    : awaitingFresh ? 'Replanned into Seva window 2. Awaiting your fresh approval — nothing is dispatched without it.'
    : 'Nothing is dispatched without your approval.';
  const chip = el('span', `status-chip${transition && !reduced() ? ' chip-in' : ''}`,
    STATUS_WORD[s.status] || s.status);
  chip.dataset.status = s.status;
  const chips = el('p', 'chip-row', chip);
  if (plan) {
    const versionChip = el('span',
      `plan-chip${(planCreated || replanned) && !reduced() ? ' chip-in' : ''}`,
      `Plan v${plan.version}${plan.supersedes ? ` · supersedes v${plan.supersedes}` : ''}`);
    chips.append(versionChip);
  }
  const head = el('div', broken ? 'banner bad' : 'banner',
    el('div', '', chips, el('h2', '', title), el('p', '', note)));
  head.setAttribute('role', 'status');
  if (broken) head.append(button('Recalculate plan', () => document.getElementById('recalculate')?.click(), 'recalculate'));
  else if (plan && !done) head.append(button(`Review plan ${plan.version}`, goApproval, 'review'));

  const alphaTile = tile('Seva Kitchen', `Window 1: ${sum(alpha)} of 25 planned`,
    cells(alpha, { anim: planCreated ? 'in' : null }),
    partnerDetails('alpha', alpha, batches, scoreFor(ALPHA),
      'No meals allocated to Seva Kitchen yet.', planCreated || replanned));
  const hope = withdrew
    ? tile('Hope Tiffin', 'Withdrawn. No meals held',
      cells(s.recovery.unmet || [], { lost: true, anim: enteredRecovery ? 'lost' : null }),
      partnerDetails('beta', [], batches, null,
        'Withdrawn — the meals above are unmet until a new plan is approved.', enteredRecovery))
    : tile('Hope Tiffin', `${sum(beta)} of 15 planned`,
      cells(beta, { anim: planCreated ? 'in' : null }),
      partnerDetails('beta', beta, batches, scoreFor(BETA),
        'No meals allocated to Hope Tiffin yet.', planCreated));
  if (withdrew) hope.classList.add('withdrawn');
  const trio = el('div', 'trio', alphaTile, hope);
  if (moved.length) {
    const next = tile('Seva window 2', `${sum(moved)} of 15${done ? ' dispatched' : ', awaiting your approval'}`,
      cells(moved, { anim: replanned ? 'moved' : null }),
      partnerDetails('alpha-window-2', moved, batches, scoreFor(ALPHA), '', replanned));
    next.classList.add('proposed');
    if (awaitingFresh) next.classList.add('awaiting');
    trio.append(next);
  }

  // Before/after comparison, derived only from real plan + recovery fields.
  let compare = null;
  if (moved.length && plan?.supersedes) {
    const beforeHope = sum(s.recovery.unmet || []);
    const before = tile(`Plan v${plan.supersedes} — before withdrawal`,
      `Seva Kitchen ${sum(alpha)} · Hope Tiffin ${beforeHope} · ` +
      `${sum(alpha) + beforeHope}/${total} meals placed`);
    before.classList.add('compare-before');
    const after = tile(`Plan v${plan.version} — replanned`,
      `Seva Kitchen ${sum(alpha) + sum(moved)} (window 1: ${sum(alpha)} + window 2: ${sum(moved)}) · ` +
      `Hope Tiffin 0 · ${committed}/${total} meals placed`);
    after.classList.add('compare-after');
    compare = el('div', `compare${replanned && !reduced() ? ' compare-in' : ''}`,
      before, el('span', 'compare-arrow', '→'), after);
    compare.setAttribute('aria-label',
      `Plan comparison: version ${plan.supersedes} placed ${sum(alpha)} meals with Seva Kitchen ` +
      `and ${beforeHope} with Hope Tiffin; version ${plan.version} places ` +
      `${sum(alpha) + sum(moved)} with Seva Kitchen and none with Hope Tiffin.`);
  }

  const checks = plan ? (App.page.checkDispatch().checks || []) : [];
  const events = (s.audit || s.auditTrail || s.recentAudit || []).slice(-4).map((e) => String(e.summary).split('. ')[0]);
  const names = [alpha.length || moved.length ? 'Seva Kitchen' : '', beta.length && !withdrew ? 'Hope Tiffin' : ''].filter(Boolean);
  const counts = { total, committed, open };
  host.replaceChildren(head,
    el('div', 'stats',
      stat(total, 'meals listed', prevCounts?.total ?? null, transition, 'total'),
      stat(committed, done ? 'dispatched' : 'in the plan', prevCounts?.committed ?? null, transition, 'committed'),
      stat(open, 'without a kitchen', prevCounts?.open ?? null, transition, 'open'),
      stat(left, 'hours:minutes left to collect', null, false, 'time')),
    trio,
    ...(compare ? [compare] : []),
    el('div', 'trio',
      tile('Checks before dispatch', '', list(checks.map((c) => `${c.ok ? '✓' : '✕'} ${c.label}`))),
      tile('What happened', '', list(events)),
      route(names, { broken, replanned: moved.length > 0, animate: planCreated || replanned || enteredRecovery })));

  for (const d of host.querySelectorAll('details.partner-details')) {
    if (openPartners.has(d.dataset.partner)) d.open = true;
  }
  if (focusKey) host.querySelector(`[data-fkey="${focusKey}"]`)?.focus();
  setApprovalHighlight(awaitingFresh);
  setMapState(broken, moved.length > 0);
  prevKey = key; prevStatus = s.status; prevPlanVersion = planVersion; prevCounts = counts;
}

/* ----- Observation of app.js-rendered regions (read-only) -----
   app.js rewrites these lists on every renderAll, including identical
   re-renders. Animate only when the region's real content signature
   changes; identical re-renders get .motion-static so nothing replays. */
function watchRegion(id) {
  const node = document.getElementById(id);
  if (!node || typeof MutationObserver === 'undefined') return;
  let sig = node.textContent;
  node.classList.add('motion-static');
  new MutationObserver(() => {
    const next = node.textContent;
    node.classList.toggle('motion-static', next === sig);
    sig = next;
  }).observe(node, { childList: true, subtree: true, characterData: true });
}
['score-list', 'offer-list', 'transport-card', 'allocation-list',
  'plan-diff', 'approval-summary', 'recovery-banner'].forEach(watchRegion);

// Audit timeline: only a genuinely new newest entry slides in and the
// connector redraws; identical re-renders stay still.
(function watchAudit() {
  const node = document.getElementById('audit-list');
  if (!node || typeof MutationObserver === 'undefined') return;
  const newest = () => node.querySelector('li')?.textContent || '';
  let sig = newest();
  new MutationObserver(() => {
    const next = newest();
    if (next === sig || !next) return;
    sig = next;
    if (reduced()) return;
    node.querySelector('li')?.classList.add('audit-new');
    node.classList.remove('audit-draw');
    void node.offsetWidth; // restart connector draw
    node.classList.add('audit-draw');
  }).observe(node, { childList: true, subtree: true, characterData: true });
})();

// React promptly to app.js state renders; the interval only ticks the clock.
(function watchVersion() {
  const node = document.getElementById('op-version');
  if (!node || typeof MutationObserver === 'undefined') return;
  new MutationObserver(() => render())
    .observe(node, { childList: true, characterData: true, subtree: true });
})();

render();
setInterval(render, 1000);
