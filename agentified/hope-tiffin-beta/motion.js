/* Hope Tiffin Beta — calm dairy-free motion (Phase 5).
   Vanilla ES module, no framework. Content is complete without this file:
   it only adds motion, the mobile-menu toggle and scroll affordances.
   Lenis 1.3.32 (MIT) is vendored in vendor/ and loaded lazily,
   only when smooth scrolling is appropriate for this visitor. */
const STAGGER_MS = 95;
const LENIS_DURATION = 1.35;

const root = document.documentElement;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = window.matchMedia('(pointer: fine)');
const coarsePointer = window.matchMedia('(pointer: coarse)');
const saveData = Boolean(navigator.connection && navigator.connection.saveData);
const animate = () => !reduced.matches;
root.classList.add('motion-on');
if (animate()) root.classList.add('motion-anim');
reduced.addEventListener?.('change', () => {
  root.classList.toggle('motion-anim', animate());
  if (!animate()) document.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-in'));
});

/* ---------- Lenis smooth scroll (lazy, guarded) ---------- */
let lenis = null;
async function initLenis() {
  if (reduced.matches || coarsePointer.matches || saveData) return;
  try {
    const { default: Lenis } = await import('./vendor/lenis.mjs');
    lenis = new Lenis({
      lerp: 0.085,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.15,
      smoothWheel: true,
      anchors: false, /* anchor clicks handled below so focus can move too */
      prevent: (node) => Boolean(node.closest?.('[data-lenis-prevent], dialog, #agent-app')),
    });
    const raf = (time) => { lenis?.raf(time); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
    lenis.on('scroll', scheduleScrollWork);
    if (document.querySelector('dialog[open]')) lenis.stop();
  } catch { lenis = null; /* native scrolling remains fully functional */ }
}
window.addEventListener('pagehide', () => { lenis?.destroy(); lenis = null; });

/* Dialogs (confirm + assistant consent) freeze the smoothed page behind them. */
const dialogObserver = new MutationObserver(() => {
  if (!lenis) return;
  if (document.querySelector('dialog[open]')) lenis.stop(); else lenis.start();
});
document.querySelectorAll('dialog').forEach((d) =>
  dialogObserver.observe(d, { attributes: true, attributeFilter: ['open'] }));

/* ---------- Floating pill nav: toggle, indicator, scrollspy ---------- */
const header = document.querySelector('.site-header');
const nav = header?.querySelector('nav');
let toggle = null, closeBtn = null, scrim = null, indicator = null, activeLink = null;

function setMenu(open, { focus = false } = {}) {
  if (!header || !toggle) return;
  header.classList.toggle('menu-open', open);
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  if (scrim) scrim.hidden = !open;
  if (lenis) { if (open) lenis.stop(); else lenis.start(); }
  if (focus) (open ? nav.querySelector('a') : toggle)?.focus();
}
const menuOpen = () => header?.classList.contains('menu-open');

if (header && nav) {
  if (!nav.id) nav.id = 'primary-nav';
  nav.classList.add('primary-nav');
  indicator = document.createElement('span');
  indicator.className = 'nav-indicator';
  indicator.setAttribute('aria-hidden', 'true');
  nav.append(indicator);

  toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'nav-toggle';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', nav.id);
  toggle.setAttribute('aria-label', 'Open menu');
  toggle.innerHTML = '<span></span><span></span><span></span>';
  header.querySelector('.wrap')?.append(toggle);
  toggle.addEventListener('click', () => setMenu(!menuOpen(), { focus: !menuOpen() }));

  closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'nav-close';
  closeBtn.textContent = 'Close menu';
  nav.prepend(closeBtn);
  closeBtn.addEventListener('click', () => setMenu(false, { focus: true }));

  scrim = document.createElement('div');
  scrim.className = 'nav-scrim';
  scrim.hidden = true;
  scrim.setAttribute('aria-hidden', 'true');
  document.body.append(scrim);
  scrim.addEventListener('click', () => setMenu(false, { focus: true }));

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menuOpen()) setMenu(false, { focus: true });
  });
  window.addEventListener('resize', () => {
    if (window.innerWidth > 880 && menuOpen()) {
      /* No focus steal on resize: only rescue focus if it sits on the
         toggle/close button, which desktop layout hides. */
      const stranded = document.activeElement === toggle ||
        document.activeElement === closeBtn;
      setMenu(false);
      if (stranded) nav.querySelector('a')?.focus();
    }
    moveIndicator(activeLink);
  });

  const links = [...nav.querySelectorAll('a[href^="#"]')];
  const moveIndicator = (link) => {
    if (!indicator || !link || window.innerWidth <= 880) { indicator?.classList.remove('is-visible'); return; }
    indicator.style.width = `${link.offsetWidth}px`;
    indicator.style.transform = `translateX(${link.offsetLeft}px)`;
    indicator.classList.add('is-visible');
  };
  window.__moveIndicator = moveIndicator;
  const setActive = (link) => {
    if (!link || link === activeLink) return;
    activeLink?.classList.remove('is-active');
    activeLink?.removeAttribute('aria-current');
    activeLink = link;
    link.classList.add('is-active');
    link.setAttribute('aria-current', 'true');
    moveIndicator(link);
  };
  links.forEach((link) => {
    link.addEventListener('mouseenter', () => moveIndicator(link));
    link.addEventListener('focus', () => moveIndicator(link));
  });
  nav.addEventListener('mouseleave', () => moveIndicator(activeLink));
  nav.addEventListener('focusout', (e) => { if (!nav.contains(e.relatedTarget)) moveIndicator(activeLink); });

  const sections = links
    .map((link) => ({ link, el: document.querySelector(link.getAttribute('href')) }))
    .filter((s) => s.el);
  if ('IntersectionObserver' in window && sections.length) {
    const spy = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) setActive(sections.find((s) => s.el === entry.target)?.link);
      }
    }, { rootMargin: '-38% 0px -55% 0px' });
    sections.forEach((s) => spy.observe(s.el));
  }
  if (sections.length) setActive(sections[0].link);
  document.fonts?.ready.then(() => moveIndicator(activeLink));
}
function moveIndicator(link) { window.__moveIndicator?.(link); }

/* ---------- Anchor clicks: Lenis when active, native otherwise ---------- */
document.addEventListener('click', (e) => {
  const link = e.target.closest?.('a[href^="#"]');
  if (!link) return;
  const hash = link.getAttribute('href');
  if (menuOpen()) setMenu(false);
  if (!lenis) return; /* native jump + scroll-margin-top */
  if (hash === '#') {
    e.preventDefault();
    lenis.scrollTo(0, { duration: LENIS_DURATION });
    history.replaceState(null, '', location.pathname + location.search);
    return;
  }
  const target = document.querySelector(hash);
  if (!target) return;
  e.preventDefault();
  lenis.scrollTo(target, { offset: -92, duration: LENIS_DURATION });
  history.replaceState(null, '', hash);
  if (link.classList.contains('skip-link')) {
    target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }
});

/* ---------- Staggered reveals ---------- */
const revealEls = [...document.querySelectorAll('[data-reveal]')];
if (!animate() || !('IntersectionObserver' in window)) {
  revealEls.forEach((el) => el.classList.add('is-in'));
} else {
  const seenPerParent = new Map();
  revealEls.forEach((el) => {
    const parent = el.parentElement;
    const i = seenPerParent.get(parent) || 0;
    seenPerParent.set(parent, i + 1);
    el.style.transitionDelay = `${Math.min(i * STAGGER_MS, 380)}ms`;
  });
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) { entry.target.classList.add('is-in'); io.unobserve(entry.target); }
    }
  }, { threshold: 0.05, rootMargin: '0px 0px 10% 0px' });
  revealEls.forEach((el) => { /* anti-flicker: above-fold visible at once */
    if (el.getBoundingClientRect().top < window.innerHeight * 0.95) {
      el.style.transitionDelay = '0ms'; el.classList.add('is-in');
    } else io.observe(el);
  });
}

/* ---------- Scroll progress, header state, parallax (rAF, transform-only) ---------- */
const progress = document.createElement('div');
progress.className = 'scroll-progress';
progress.setAttribute('aria-hidden', 'true');
document.body.append(progress);
const parallaxEls = animate() && finePointer.matches
  ? [...document.querySelectorAll('[data-parallax]')] : [];
let scrollQueued = false;
function scheduleScrollWork() {
  if (scrollQueued) return;
  scrollQueued = true;
  requestAnimationFrame(() => {
    scrollQueued = false;
    const y = window.scrollY;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
    header?.classList.toggle('is-scrolled', y > 24);
    for (const el of parallaxEls) {
      const rect = el.parentElement.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) continue;
      const factor = Number(el.dataset.parallax) || 0.05;
      const offset = Math.max(-30, Math.min(30,
        (rect.top + rect.height / 2 - window.innerHeight / 2) * -factor));
      el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
    }
  });
}
window.addEventListener('scroll', scheduleScrollWork, { passive: true });
window.addEventListener('resize', scheduleScrollWork);
scheduleScrollWork();

/* ---------- Magnetic primary buttons + restrained cursor highlight ---------- */
if (animate() && finePointer.matches) {
  document.querySelectorAll('.button-primary, .button-accent').forEach((btn) => {
    btn.addEventListener('pointermove', (e) => {
      const r = btn.getBoundingClientRect();
      btn.style.setProperty('--mx', `${((e.clientX - r.left) / r.width - 0.5) * 7}px`);
      btn.style.setProperty('--my', `${((e.clientY - r.top) / r.height - 0.5) * 5}px`);
    });
    btn.addEventListener('pointerleave', () => {
      btn.style.setProperty('--mx', '0px');
      btn.style.setProperty('--my', '0px');
    });
  });

  const glow = document.createElement('div');
  glow.className = 'cursor-glow';
  glow.setAttribute('aria-hidden', 'true');
  document.body.append(glow);
  let gx = -400, gy = -400, tx = gx, ty = gy, glowRaf = null;
  const glowStep = () => {
    gx += (tx - gx) * 0.12; gy += (ty - gy) * 0.12;
    glow.style.transform = `translate3d(${gx}px, ${gy}px, 0) translate(-50%, -50%)`;
    glowRaf = Math.abs(tx - gx) + Math.abs(ty - gy) > 0.5
      ? requestAnimationFrame(glowStep) : null;
  };
  window.addEventListener('pointermove', (e) => {
    tx = e.clientX; ty = e.clientY;
    glow.classList.add('is-on');
    if (!glowRaf) glowRaf = requestAnimationFrame(glowStep);
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => glow.classList.remove('is-on'));
}

initLenis();

/* Keyboard users must never tab into an invisible reveal target. */
document.addEventListener('focusin', (e) => {
  const el = e.target.closest?.('[data-reveal]:not(.is-in)');
  if (el) { el.style.transitionDelay = '0ms'; el.classList.add('is-in'); }
});

/* Example-prompt chips: copy the prompt and glide to the assistant.
   Honest by design — this never fakes a chat reply; the visitor pastes
   the prompt into the official runtime assistant themselves. */
document.querySelectorAll(".prompt-chip[data-prompt]").forEach((chip) => {
  chip.addEventListener("click", async () => {
    const text = chip.getAttribute("data-prompt") || "";
    try { await navigator.clipboard.writeText(text); chip.textContent = "Copied — paste it in the assistant ↓"; }
    catch { chip.textContent = text; }
    const target = document.getElementById("assistant");
    if (target) target.scrollIntoView({ behavior: (typeof reduced === "boolean" ? reduced : reduced.matches) ? "auto" : "smooth", block: "start" });
    else location.href = "command.html#assistant";
  });
});
/* Pause floating animation when its section leaves the viewport. */
if ("IntersectionObserver" in window) {
  const floatIO = new IntersectionObserver((es) => es.forEach((e) =>
    e.target.classList.toggle("is-offscreen", !e.isIntersecting)), { rootMargin: "80px" });
  document.querySelectorAll(".hero,.home-hero,.board,.hero-ledger").forEach((el) => floatIO.observe(el));
}

/* ------------------------------------------------ P2 accessibility fixes
   Generic, app.js-independent: skip-link focus, validation error
   association (aria-invalid / aria-describedby + focus), and focus
   restore when a dialog / assistant modal closes. */
(() => {
  const prefersReduced = () =>
    matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Skip link: move focus to the target as well as scrolling to it.
     Default anchor / Lenis scrolling is left in charge (no
     preventDefault), so this works with and without Lenis; focusing
     with preventScroll stops the browser fighting that scroll. */
  document.addEventListener("click", (e) => {
    const link = e.target.closest?.(".skip-link[href^='#']");
    if (!link) return;
    const target = document.getElementById(link.hash.slice(1));
    if (!target) return;
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  });

  /* Dialog / assistant-modal focus restore. The runtime assistant
     modal is a .ns-modal div (not a <dialog>), so closing it can drop
     focus to <body>. Remember the last element focused outside any
     modal; when a modal closes/removes and focus is lost (body,
     disconnected, or still inside the closed modal), restore it.
     Native showModal already restores focus, so this is a no-op
     there, and it never steals focus the app deliberately moved. */
  const MODAL = "dialog, .ns-modal, [role='dialog'], [role='alertdialog']";
  let lastOutsideFocus = null;
  const openModals = new Map();
  document.addEventListener("focusin", (e) => {
    if (!e.target.closest?.(MODAL)) lastOutsideFocus = e.target;
  });
  const modalVisible = (el) =>
    el.isConnected && !el.hidden &&
    (el.tagName === "DIALOG" ? el.open : el.getClientRects().length > 0);
  let scanQueued = false;
  const scanModals = () => {
    scanQueued = false;
    document.querySelectorAll(MODAL).forEach((el) => {
      if (modalVisible(el) && !openModals.has(el))
        openModals.set(el, lastOutsideFocus);
    });
    for (const [el, opener] of [...openModals]) {
      if (modalVisible(el)) continue;
      openModals.delete(el);
      requestAnimationFrame(() => {
        const active = document.activeElement;
        const lost = !active || active === document.body ||
          !active.isConnected || el.contains(active);
        if (lost && opener?.isConnected && opener !== document.body &&
            opener.getClientRects().length > 0)
          opener.focus({ preventScroll: true });
      });
    }
  };
  new MutationObserver(() => {
    if (!scanQueued) { scanQueued = true; requestAnimationFrame(scanModals); }
  }).observe(document.documentElement, {
    childList: true, subtree: true,
    attributes: true, attributeFilter: ["open", "hidden", "class", "style"],
  });
  scanModals();

  /* Validation errors: app.js renders domain errors into aria-live
     result regions (.result.is-error, .notice.bad[role=alert]) with
     no field association. Observe those regions; for an error caused
     by a just-submitted/clicked form control, mark the fields that
     are natively invalid or named in the error text with
     aria-invalid + aria-describedby -> the error summary, then focus
     the first such field, or the summary itself when no field can be
     identified safely (domain refusals). Errors not caused by a
     recent user action never steal focus. */
  const RESULT = ".result, #listing-result, #private-result, #dispatch-dialog-error";
  const STOP = new Set(("meals meal batch window reserve reservation evaluate " +
    "form input field value please required custom second recovery include " +
    "manual update save review accepted lines area only never exact public " +
    "shared peers optional details private contact assign assignment " +
    "pickup food areas").split(" "));
  let pending = null;
  document.addEventListener("submit", (e) => {
    pending = { form: e.target, at: Date.now() };
  }, true);
  document.addEventListener("click", (e) => {
    const btn = e.target.closest?.("button, input[type='submit']");
    if (btn && !btn.closest(".ns-modal"))
      pending = { form: btn.closest("form"), at: Date.now() };
  }, true);

  const describedBy = (el, id, add) => {
    const ids = new Set((el.getAttribute("aria-describedby") || "")
      .split(/\s+/).filter(Boolean));
    if (add) ids.add(id); else ids.delete(id);
    if (ids.size) el.setAttribute("aria-describedby", [...ids].join(" "));
    else el.removeAttribute("aria-describedby");
  };
  const clearInvalid = (form) => {
    if (!form) return;
    form.querySelectorAll("[aria-invalid='true']").forEach((f) => {
      f.removeAttribute("aria-invalid");
      if (f.dataset.a11yErrorId) {
        describedBy(f, f.dataset.a11yErrorId, false);
        delete f.dataset.a11yErrorId;
      }
    });
    if (form.dataset.a11yErrorId) {
      describedBy(form, form.dataset.a11yErrorId, false);
      delete form.dataset.a11yErrorId;
    }
  };
  document.addEventListener("input", (e) => {
    const f = e.target;
    if (f.getAttribute?.("aria-invalid") === "true") {
      f.removeAttribute("aria-invalid");
      if (f.dataset.a11yErrorId) {
        describedBy(f, f.dataset.a11yErrorId, false);
        delete f.dataset.a11yErrorId;
      }
    }
  });

  const tokensOf = (field) => {
    const raw = `${field.id || ""} ${field.name || ""}`
      .replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
    return raw.split(/[^a-z]+/).filter((t) => t.length >= 4 && !STOP.has(t));
  };
  let errorSeq = 0;
  const handleResult = (box) => {
    const text = box.textContent.trim();
    if (!text) return;
    const isError = box.classList.contains("is-error") ||
      box.querySelector(".notice.bad");
    const isOk = box.classList.contains("is-ok") ||
      box.querySelector(".notice.good");
    const form = box.closest("form") || pending?.form || null;
    if (isOk && !isError) { clearInvalid(form); return; }
    if (!isError) return;
    if (!pending || Date.now() - pending.at > 4000) return;
    pending = null; /* consume: one focus move per user action */
    if (!box.id) box.id = `form-error-${++errorSeq}`;
    if (!box.hasAttribute("tabindex")) box.setAttribute("tabindex", "-1");
    clearInvalid(form);
    const fields = form ? [...form.querySelectorAll("input, select, textarea")]
      .filter((f) => !f.disabled && f.type !== "hidden" &&
        f.type !== "submit" && f.type !== "button") : [];
    const lower = ` ${text.toLowerCase().replace(/-/g, "")} `;
    const candidates = fields.filter((f) =>
      (f.willValidate && !f.validity.valid) ||
      tokensOf(f).some((t) => lower.includes(t)));
    candidates.slice(0, 8).forEach((f) => {
      f.setAttribute("aria-invalid", "true");
      f.dataset.a11yErrorId = box.id;
      describedBy(f, box.id, true);
    });
    if (!candidates.length && form) {
      form.dataset.a11yErrorId = box.id;
      describedBy(form, box.id, true);
    }
    /* Focus: first identified field, else the error summary. Never
       pull focus out of an open dialog for an error outside it. */
    const active = document.activeElement;
    const activeDialog = active?.closest?.("dialog, .ns-modal");
    if (activeDialog && !activeDialog.contains(box)) return;
    const target = candidates[0] || box;
    target.focus({ preventScroll: true });
    target.scrollIntoView({
      behavior: prefersReduced() ? "auto" : "smooth", block: "center",
    });
  };
  const queuedBoxes = new Set();
  let boxesQueued = false;
  const queueBox = (box) => {
    if (!box) return;
    queuedBoxes.add(box);
    if (boxesQueued) return;
    boxesQueued = true;
    requestAnimationFrame(() => {
      boxesQueued = false;
      const boxes = [...queuedBoxes];
      queuedBoxes.clear();
      boxes.forEach(handleResult);
    });
  };
  new MutationObserver((mutations) => {
    for (const m of mutations) {
      queueBox(m.target.closest?.(RESULT));
      m.addedNodes?.forEach((n) => {
        if (n.nodeType !== 1) return;
        if (n.matches?.(RESULT)) queueBox(n);
        n.querySelectorAll?.(RESULT).forEach(queueBox);
        queueBox(n.closest?.(RESULT));
      });
    }
  }).observe(document.body, {
    childList: true, subtree: true,
    attributes: true, attributeFilter: ["class"],
  });
})();
