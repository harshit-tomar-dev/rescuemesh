/* RescueMesh AI chatbox — hosted AI first (main site, /api/chat, no visitor
   key). Official BYOK runtime mount (#agent-app) is demoted to a collapsed
   Advanced section for Open Agentic Web conformance. Guide answers are
   deterministic help content, clearly labelled, never faked AI replies. */
(() => {
  const fab = document.querySelector(".ai-fab");
  if (!fab || document.querySelector(".chatbox-panel")) return;
  const agentName = fab.textContent.trim().replace(/^Ask the\s+/i, "").replace(/\s+Agent$/i, "") || "Rescue";
  const isMain = !document.querySelector(".primary-nav");
  const HELP = [
    ["Run the Evening Harvest demo", "Use the demo button below (or ask the live agent with your key). It allocates 40 synthetic meals: 25 to Seva Kitchen, 15 to Hope Tiffin, then needs your approval before dispatch."],
    ["What if Hope withdraws?", "Rescue Recovery invalidates Hope's offer, shows 15 unmet meals, re-asks Seva's recovery window, replans 40/40 and asks for fresh approval. It never silently dispatches the old plan."],
    ["Why was the milk batch rejected?", "Hope Tiffin is dairy-free. Batch B1 declares milk, so deterministic allergen rules reject it there; B2 (dairy-free) and B3 are accepted. Safety is code, not AI opinion."],
    ["Do I need an API key?", "No. RescueMesh AI is hosted and works automatically — just ask. A bring-your-own-key Open Agentic Web agent is available under Advanced for judges who want peer-site agent calls with their own provider."],
    ["Explain Rescue Recovery", "When a partner withdraws, the coordinator identifies affected meals, discovers alternative capacity, rechecks diet/allergen/transport, shows a before/after diff, and requires fresh human approval."],
  ];
  const panel = document.createElement("section");
  panel.className = "chatbox-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "false");
  panel.setAttribute("aria-label", `Ask the ${agentName} Agent`);
  panel.hidden = true;
  panel.innerHTML = `
    <div class="chatbox-head">
      <div><strong>${agentName} Agent</strong>
      <span class="chatbox-status" role="status">${isMain ? "RescueMesh AI · Online · no key needed" : "Guide ready · hosted AI on the main site"}</span></div>
      <div class="chatbox-actions">
        <button type="button" class="chatbox-close" aria-label="Close assistant panel">×</button>
      </div>
    </div>
    <div class="chatbox-body" data-lenis-prevent>
      <p class="chatbox-note">Specialised in RescueMesh. <strong>Guide</strong> answers are instant help
      content (not AI). <strong>Live AI</strong> chat below runs the official agent in your
      browser with your own Otari/OpenRouter key — synthetic demo data only.</p>
      <div class="prompt-chips chatbox-chips" role="group" aria-label="Quick prompts"></div>
      <div class="chatbox-guide" aria-live="polite"></div>
      <div class="chatbox-mount"></div>
    </div>`;
  document.body.append(panel);
  const chips = panel.querySelector(".chatbox-chips");
  const guide = panel.querySelector(".chatbox-guide");
  const mountSlot = panel.querySelector(".chatbox-mount");
  const statusPill = panel.querySelector(".chatbox-status");
  const gearBtn = panel.querySelector(".chatbox-gear");
  let sendHosted = null;
  let lastFocus = null, moved = false, settingsTimer = null;

  function showGuide(q, a) {
    guide.innerHTML = "";
    const box = document.createElement("div"); box.className = "chatbox-answer";
    const tag = document.createElement("span"); tag.className = "chatbox-tag"; tag.textContent = "Guide · not AI";
    const h = document.createElement("strong"); h.textContent = q;
    const p = document.createElement("p"); p.textContent = a;
    box.append(tag, h, p); guide.append(box);
    box.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  function fillChat(text) {
    if (sendHosted) { sendHosted(text); return; }
    const hit = HELP.find(([q]) => q === text);
    if (hit) showGuide(hit[0], hit[1]);
  }
  for (const [q, a] of HELP) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "prompt-chip"; b.textContent = q;
    b.addEventListener("click", () => { if (sendHosted) fillChat(q); else showGuide(q, a); });
    chips.append(b);
  }
  const demoBtn = document.querySelector("#start-demo, #launch-demo");
  if (demoBtn && isMain) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "prompt-chip chatbox-demo"; b.textContent = "▶ Run demo on this page";
    b.addEventListener("click", () => { close(); demoBtn.click(); demoBtn.scrollIntoView({ behavior: "smooth", block: "center" }); });
    chips.prepend(b);
  }
  function hostMount() {
    if (moved) return; moved = true;
    let status = document.querySelector("#assistant-status");
    let app = document.querySelector("#agent-app");
    if (app) {
      const home = document.createElement("div");
      home.className = "chatbox-home";
      home.innerHTML = `<p>The live assistant now lives in the chat panel.</p>`;
      const reopen = document.createElement("button");
      reopen.type = "button"; reopen.className = "btn secondary"; reopen.textContent = `Open the ${agentName} Agent`;
      reopen.addEventListener("click", () => open(reopen));
      home.append(reopen); app.before(home);
    } else {
      status = document.createElement("p"); status.id = "assistant-status"; status.setAttribute("role", "status");
      status.textContent = "Connecting the assistant…";
      app = document.createElement("div"); app.id = "agent-app"; app.setAttribute("data-lenis-prevent", "");
      app.innerHTML = `<div data-ns-slot="header"></div><div data-ns-slot="chat"></div>
        <div data-ns-slot="agents"></div><div data-ns-slot="settings"></div>`;
    }
    if (status) mountSlot.append(status);
    mountSlot.append(app);
    if (status) {
      const sync = () => {
        const t = status.textContent || "";
        if (!isMain) statusPill.textContent = "Guide ready · hosted AI on the main site";
      };
      sync(); new MutationObserver(sync).observe(status, { childList: true, characterData: true, subtree: true });
    }
  }
  function settingsFallback() {
    showGuide("⚙ AI model settings",
      "The advanced agent could not load here. Everyday RescueMesh AI above needs no key. "
      + "Advanced is only for judges/developers who want peer-site agent calls with their own provider key, entered in the official runtime settings and stored only in their browser.");
  }
  function openSettings(from) {
    if (panel.hidden) open(from || gearBtn);
    const adv = panel.querySelector(".chatbox-advanced"); if (adv) adv.open = true;
    gearBtn.setAttribute("aria-busy", "true");
    let tries = 0, done = false;
    clearInterval(settingsTimer);
    const attempt = () => {
      const app = panel.querySelector("#agent-app");
      const summary = app?.querySelector(".ns-settings > summary, [data-ns-slot='settings'] summary")
        || [...(app?.querySelectorAll("summary,button") || [])]
          .find((el) => /AI model settings/i.test(el.textContent || ""));
      if (done) return;
      if (summary) {
        done = true; clearInterval(settingsTimer); gearBtn.removeAttribute("aria-busy");
        const details = summary.closest("details");
        if (details) details.open = true;
        summary.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        const target = app.querySelector("#ns-connect-otari, #ns-key") || summary;
        setTimeout(() => target.focus({ preventScroll: true }), 60);
        return;
      }
      const status = panel.querySelector("#assistant-status");
      if (/could not load/i.test(status?.textContent || "") || ++tries > 80) {
        done = true; clearInterval(settingsTimer); gearBtn.removeAttribute("aria-busy"); settingsFallback();
      }
    };
    attempt();
    if (!done) settingsTimer = setInterval(attempt, 100);
  }
  gearBtn.addEventListener("click", () => openSettings(gearBtn));
  function open(from) {
    lastFocus = from || document.activeElement;
    hostMount();
    panel.hidden = false;
    requestAnimationFrame(() => panel.classList.add("is-open"));
    fab.setAttribute("aria-expanded", "true");
    document.documentElement.classList.add("chatbox-open");
    (panel.querySelector("#hosted-input") || panel.querySelector(".chatbox-close")).focus({ preventScroll: true });
  }
  function close() {
    clearInterval(settingsTimer); gearBtn.removeAttribute("aria-busy");
    panel.classList.remove("is-open");
    fab.setAttribute("aria-expanded", "false");
    document.documentElement.classList.remove("chatbox-open");
    const done = () => { panel.hidden = true; };
    matchMedia("(prefers-reduced-motion: reduce)").matches ? done() : setTimeout(done, 320);
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
  }
  fab.setAttribute("aria-haspopup", "dialog"); fab.setAttribute("aria-expanded", "false");
  document.addEventListener("click", (e) => {
    const settingsTrigger = e.target.closest?.("[data-open-ai-settings]");
    if (settingsTrigger && !panel.contains(settingsTrigger)) { e.preventDefault(); openSettings(settingsTrigger); return; }
    const trigger = e.target.closest?.(".ai-fab, a[href$='#assistant']");
    if (trigger && !panel.contains(trigger)) { e.preventDefault(); panel.hidden ? open(trigger) : close(); }
  });
  panel.querySelector(".chatbox-close").addEventListener("click", close);
  document.addEventListener("keydown", (e) => {
    if (panel.hidden) return;
    if (e.key === "Escape") {
      const details = panel.querySelector(".ns-settings[open]");
      if (details && details.contains(document.activeElement)) {
        e.preventDefault(); details.open = false; gearBtn.focus({ preventScroll: true }); return;
      }
      e.preventDefault(); close();
    }
    if (e.key === "Tab") { /* keep focus inside panel */
      const f = [...panel.querySelectorAll("button,a[href],input,select,textarea,[tabindex]:not([tabindex='-1'])")]
        .filter((el) => !el.disabled && el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  if (!isMain) {
    const box = panel.querySelector(".chatbox-hosted");
    box.innerHTML = `<div class="hosted-head"><strong>RescueMesh AI</strong>
      <span class="chatbox-tag">Hosted · no key needed</span></div>
      <p class="small muted">Realtime AI chat and support tickets run on the main RescueMesh site.</p>
      <p><a class="btn accent" href="https://rescuemesh-coordinator.vercel.app/#assistant">Open RescueMesh AI</a></p>`;
  }
  if (!document.querySelector("#agent-app")) hostMount();
  if (location.hash === "#assistant") open(fab);
  if (location.hash === "#ai-settings") openSettings(fab);
})();
