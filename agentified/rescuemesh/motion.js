/* RescueMesh motion layer (Phase 3).
   Progressive enhancement only: every page is complete without this file.
   Smooth scroll is Lenis 1.3.32 (MIT), vendored in vendor/lenis/ and loaded
   dynamically only when motion is welcome. All animation is transform /
   opacity; prefers-reduced-motion gets a fully static page. */

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = matchMedia("(pointer: fine)").matches;
const coarsePointer = matchMedia("(pointer: coarse)").matches;
const saveData = Boolean(navigator.connection && navigator.connection.saveData);
let motionOK = !reduced.matches;
const root = document.documentElement;
root.classList.add("js");
if (motionOK) root.classList.add("motion");
/* Live-listen like the peer sites: if the visitor turns reduced motion
   on mid-session, go static immediately (reveals shown, progress
   hidden, Lenis destroyed). Turning it back off does not restart
   one-shot setup (reveals/stats/hero) until the next page load. */
let lenisInstance = null;
reduced.addEventListener?.("change", () => {
  motionOK = !reduced.matches;
  root.classList.toggle("motion", motionOK);
  if (!motionOK) {
    document.querySelectorAll("[data-reveal]").forEach((el) => el.classList.add("is-in"));
    if (progress) progress.style.display = "none";
    lenisInstance?.destroy?.();
    lenisInstance = null;
    root.dataset.smoothScroll = "native";
    root.classList.remove("lenis-on");
  } else if (progress) {
    progress.style.display = "";
  }
});

/* ------------------------------------------------------------------ nav */
const header = document.querySelector(".site-header");
const headerInner = header ? header.querySelector(".wrap") : null;
const nav = header ? header.querySelector(".main-nav") : null;
let indicator = null;
let activeLink = null;
let menuButton = null;

function pageOf(href) {
  try { return new URL(href, location.href).pathname.split("/").pop() || "index.html"; }
  catch { return ""; }
}
const here = location.pathname.split("/").pop() || "index.html";

function moveIndicator(link) {
  if (!indicator || !link || !nav) return;
  indicator.style.setProperty("--ind-x", `${link.offsetLeft}px`);
  indicator.style.setProperty("--ind-w", `${link.offsetWidth}px`);
  const first = !indicator.classList.contains("is-on");
  indicator.classList.add("is-on");
  if (first) requestAnimationFrame(() =>
    requestAnimationFrame(() => indicator.classList.add("is-animated")));
  nav.querySelectorAll("a").forEach((a) =>
    a.classList.toggle("is-indicated", a === link));
}

if (header && headerInner && nav) {
  header.classList.add("pill-nav");
  if (!nav.id) nav.id = "main-nav";
  const links = [...nav.querySelectorAll("a")];
  activeLink =
    links.find((a) => a.getAttribute("aria-current") === "page") ||
    links.find((a) => pageOf(a.getAttribute("href")) === here && !a.hash) ||
    links[0];

  indicator = document.createElement("span");
  indicator.className = "nav-indicator";
  indicator.setAttribute("aria-hidden", "true");
  nav.prepend(indicator);
  root.classList.add("nav-ready");
  // Position after layout/fonts so the pill starts on the active page.
  requestAnimationFrame(() => moveIndicator(activeLink));
  if (document.fonts && document.fonts.ready)
    document.fonts.ready.then(() => moveIndicator(activeLink));
  addEventListener("resize", () => moveIndicator(activeLink), { passive: true });

  for (const link of links) {
    link.addEventListener("pointerenter", () => moveIndicator(link));
    link.addEventListener("focus", () => moveIndicator(link));
  }
  nav.addEventListener("pointerleave", () => moveIndicator(activeLink));
  nav.addEventListener("focusout", (e) => {
    if (!nav.contains(e.relatedTarget)) moveIndicator(activeLink);
  });

  /* Mobile menu: injected so no-JS visitors simply see the wrapped links. */
  menuButton = document.createElement("button");
  menuButton.type = "button";
  menuButton.className = "nav-toggle";
  menuButton.setAttribute("aria-expanded", "false");
  menuButton.setAttribute("aria-controls", nav.id);
  menuButton.setAttribute("aria-label", "Open menu");
  menuButton.innerHTML =
    '<span class="nav-toggle-bars" aria-hidden="true"><i></i><i></i></span><span>Menu</span>';
  headerInner.append(menuButton);

  const setMenu = (open, focusButton = false) => {
    header.classList.toggle("menu-open", open);
    menuButton.setAttribute("aria-expanded", String(open));
    menuButton.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    if (focusButton) menuButton.focus();
  };
  menuButton.addEventListener("click", () =>
    setMenu(!header.classList.contains("menu-open")));
  nav.addEventListener("click", (e) => {
    if (e.target.closest("a")) setMenu(false);
  });
  document.addEventListener("click", (e) => {
    if (header.classList.contains("menu-open") && !header.contains(e.target))
      setMenu(false); /* no focus steal: the click target keeps focus */
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && header.classList.contains("menu-open"))
      setMenu(false, true);
  });
  matchMedia("(min-width: 861px)").addEventListener("change", (e) => {
    if (e.matches) {
      const hadToggleFocus = document.activeElement === menuButton;
      setMenu(false);
      if (hadToggleFocus) (activeLink || links[0])?.focus();
    }
    moveIndicator(activeLink);
  });

  /* Active-section tracking: a same-page hash link (e.g. #assistant on the
     command centre) takes the indicator while its section is in view. */
  const hashLinks = links.filter((a) => {
    const url = new URL(a.getAttribute("href"), location.href);
    return url.hash && pageOf(a.getAttribute("href")) === here;
  });
  if (hashLinks.length && "IntersectionObserver" in window) {
    const pageLink = activeLink;
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const link = hashLinks.find((a) => a.hash === `#${entry.target.id}`);
        if (!link) continue;
        if (entry.isIntersecting) { activeLink = link; moveIndicator(link); }
        else if (activeLink === link) { activeLink = pageLink; moveIndicator(pageLink); }
      }
    }, { rootMargin: "-30% 0px -55% 0px" });
    for (const a of hashLinks) {
      const section = document.querySelector(a.hash);
      if (section) io.observe(section);
    }
  }
}

/* ------------------------------------------------------- scroll progress */
let progress = null;
if (motionOK) {
  progress = document.createElement("div");
  progress.className = "scroll-progress";
  progress.setAttribute("aria-hidden", "true");
  document.body.append(progress);
}

/* ------------------------------------------------------------- reveals */
const REVEAL_SELECTOR =
  ".card, .role, .tile, .banner, .ledger, section.block > h2, " +
  "section.block > .eyebrow, [data-reveal]";
if (motionOK && "IntersectionObserver" in window) {
  const els = [...document.querySelectorAll(REVEAL_SELECTOR)];
  const perParent = new Map();
  for (const el of els) {
    if (!el.hasAttribute("data-reveal")) el.setAttribute("data-reveal", "");
    const n = perParent.get(el.parentElement) || 0;
    perParent.set(el.parentElement, n + 1);
    el.style.setProperty("--reveal-delay", `${Math.min(n, 5) * 70}ms`);
  }
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-in");
        io.unobserve(entry.target);
      }
    }
  }, { threshold: 0.05, rootMargin: "0px 0px 10% 0px" });
  /* Anti-flicker: above-the-fold content is visible immediately on page
     switch — reveal animation is only for below-fold elements. */
  els.forEach((el) => {
    if (el.getBoundingClientRect().top < innerHeight * 0.95) {
      el.style.setProperty("--reveal-delay", "0ms");
      el.classList.add("is-in");
    } else io.observe(el);
  });
} else {
  document.querySelectorAll("[data-reveal]").forEach((el) => el.classList.add("is-in"));
}

/* --------------------------------------------------------- animated stats */
if (motionOK && "IntersectionObserver" in window) {
  const stats = [...document.querySelectorAll("[data-count]")];
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      io.unobserve(entry.target);
      const el = entry.target;
      const target = Number(el.dataset.count);
      if (!Number.isFinite(target)) continue;
      const start = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - start) / 900);
        el.textContent = String(Math.round(target * (1 - Math.pow(1 - t, 3))));
        if (t < 1) requestAnimationFrame(tick);
        else el.textContent = String(target);
      };
      requestAnimationFrame(tick);
    }
  }, { threshold: 0.4 });
  stats.forEach((el) => io.observe(el));
}

/* ------------------------------------------- parallax + path drawing etc */
const parallaxEls = motionOK ? [...document.querySelectorAll("[data-parallax]")] : [];
const drawPaths = motionOK ? [...document.querySelectorAll("[data-draw-path]")] : [];
let scrollQueued = false;

function onScrollFrame() {
  scrollQueued = false;
  const y = scrollY;
  if (header) header.classList.toggle("is-scrolled", y > 24);
  if (progress) {
    const max = document.documentElement.scrollHeight - innerHeight;
    progress.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
  }
  for (const el of parallaxEls) {
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) continue;
    const speed = Number(el.dataset.parallax) || 0.06;
    const offset = (r.top + r.height / 2 - innerHeight / 2) * -speed;
    el.style.setProperty("--py", `${offset.toFixed(1)}px`);
  }
  for (const el of drawPaths) {
    const r = el.getBoundingClientRect();
    const t = Math.min(1, Math.max(0,
      (innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.4)));
    el.style.setProperty("--draw", t.toFixed(3));
  }
}
function queueScroll() {
  if (!scrollQueued) { scrollQueued = true; requestAnimationFrame(onScrollFrame); }
}
addEventListener("scroll", queueScroll, { passive: true });
addEventListener("resize", queueScroll, { passive: true });
onScrollFrame();

/* ------------------------------------------------- story step tracking */
const story = document.querySelector("[data-story]");
if (story && "IntersectionObserver" in window) {
  const steps = [...story.querySelectorAll("[data-story-step]")];
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      steps.forEach((s) => s.classList.toggle("is-active", s === entry.target));
      story.dataset.activeStep = entry.target.dataset.storyStep;
    }
  }, { rootMargin: "-42% 0px -42% 0px" });
  steps.forEach((s) => io.observe(s));
}

/* ------------------------------------------- magnetic + cursor highlight */
if (motionOK && finePointer && !coarsePointer) {
  const magnets = document.querySelectorAll(
    "[data-magnetic], .home-hero .btn, .main-nav a");
  for (const el of magnets) {
    el.classList.add("magnetic");
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) * 0.18;
      const dy = (e.clientY - (r.top + r.height / 2)) * 0.28;
      el.style.setProperty("--mx", `${dx.toFixed(1)}px`);
      el.style.setProperty("--my", `${dy.toFixed(1)}px`);
    });
    el.addEventListener("pointerleave", () => {
      el.style.setProperty("--mx", "0px");
      el.style.setProperty("--my", "0px");
    });
  }

  const glow = document.createElement("div");
  glow.className = "cursor-glow";
  glow.setAttribute("aria-hidden", "true");
  document.body.append(glow);
  let gx = -400, gy = -400, tx = gx, ty = gy, glowRaf = 0;
  const glowTick = () => {
    gx += (tx - gx) * 0.12; gy += (ty - gy) * 0.12;
    glow.style.transform = `translate3d(${gx}px, ${gy}px, 0)`;
    if (Math.abs(tx - gx) > 0.5 || Math.abs(ty - gy) > 0.5)
      glowRaf = requestAnimationFrame(glowTick);
    else glowRaf = 0;
  };
  addEventListener("pointermove", (e) => {
    tx = e.clientX; ty = e.clientY;
    glow.classList.add("is-on");
    if (!glowRaf) glowRaf = requestAnimationFrame(glowTick);
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () =>
    glow.classList.remove("is-on"));
}

/* SVG meal particles: SMIL begins only when motion is welcome, so the
   no-JS and reduced-motion hero shows them parked on the pathways. */
if (motionOK) {
  document.querySelectorAll("animateMotion").forEach((a) => {
    try { a.beginElement(); } catch { /* static dots are fine */ }
  });
}

/* ------------------------------------------------------------ Lenis scroll
   Native scrolling stays in charge for reduced motion, touch/coarse
   pointers and data-saver visitors. Dialogs and internally scrolling
   panels are excluded so they keep their own native scroll. */
document.querySelectorAll("dialog, .audit-feed, pre").forEach((el) =>
  el.setAttribute("data-lenis-prevent", ""));

async function initSmoothScroll() {
  if (!motionOK || coarsePointer || saveData) {
    root.dataset.smoothScroll = "native";
    return;
  }
  try {
    const { default: Lenis } = await import("./vendor/lenis/lenis.mjs");
    if (!motionOK) { root.dataset.smoothScroll = "native"; return; }
    const lenis = new Lenis({
      autoRaf: true,
      lerp: 0.085,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.15,
      smoothWheel: true,
      allowNestedScroll: true,
      anchors: { offset: -104 },
      prevent: (node) => Boolean(node.closest &&
        node.closest("dialog, [data-lenis-prevent], .ns-msgs, textarea")),
    });
    root.dataset.smoothScroll = "lenis";
    root.classList.add("lenis-on");
    // Keep anchor targets clear of the floating pill even mid-glide.
    addEventListener("hashchange", queueScroll);
    return lenis;
  } catch {
    root.dataset.smoothScroll = "native"; // honest fallback, page still works
  }
}
initSmoothScroll().then((l) => { lenisInstance = l || null; });

/* ------------------------------------------------ Three.js hero (lazy) */
const heroMount = document.getElementById("hero-scene");
if (heroMount && motionOK && !saveData && innerWidth >= 640) {
  const start = () => {
    import("./hero-scene.js")
      .then((m) => m.initHeroScene(heroMount))
      .catch(() => { heroMount.dataset.scene = "fallback"; });
  };
  // After first paint, then idle: the ledger/SVG hero is already complete.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if ("requestIdleCallback" in window)
      requestIdleCallback(start, { timeout: 2500 });
    else setTimeout(start, 350);
  }));
} else if (heroMount) {
  heroMount.dataset.scene = "fallback";
}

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
