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
    ["Run the Evening Harvest demo", "Use the demo button below (or ask RescueMesh AI above — no key needed). It allocates 40 synthetic meals: 25 to Seva Kitchen, 15 to Hope Tiffin, then needs your approval before dispatch."],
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
      <p class="chatbox-note">${isMain
        ? "<strong>Ask RescueMesh AI</strong> — ask anything, no API key or sign-in needed. Synthetic demo data only; safety decisions are deterministic code."
        : "Instant <strong>Guide</strong> answers here. For realtime AI chat, use <strong>RescueMesh AI</strong> on the main site — no API key needed."}</p>
      <div class="chatbox-hosted"></div>
      <div class="prompt-chips chatbox-chips" role="group" aria-label="Quick prompts"></div>
      <div class="chatbox-guide" aria-live="polite"></div>
      <details class="chatbox-advanced">
        <summary>Advanced: Open Agentic Web agent (bring your own key)</summary>
        <p class="small muted">For judges/developers: the official runtime agent can call peer
        sites with your own provider key and your consent. Everyday questions above need no key.</p>
        <button type="button" class="chatbox-gear prompt-chip" aria-label="Open advanced AI model settings"><span aria-hidden="true">⚙</span> AI model settings</button>
        <div class="chatbox-mount"></div>
      </details>
    </div>`;
  document.body.append(panel);
  panel.id = "rescue-chat";
  fab.setAttribute("aria-controls", panel.id);
  const dock = document.createElement("div");
  dock.className = "assistant-dock";
  const settings = document.createElement("button");
  settings.type = "button";
  settings.setAttribute("aria-controls", "agent-app");
  settings.setAttribute("aria-label", "Open advanced agent settings");
  settings.title = "Advanced agent settings";
  settings.textContent = "\u2699";
  settings.addEventListener("click", () => openSettings(settings));
  fab.before(dock);
  dock.append(settings, fab);
  const chips = panel.querySelector(".chatbox-chips");
  const guide = panel.querySelector(".chatbox-guide");
  const mountSlot = panel.querySelector(".chatbox-mount");
  const statusPill = panel.querySelector(".chatbox-status");
  const gearBtn = panel.querySelector(".chatbox-gear");
  let sendHosted = null, hostedUnavailable = false;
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
    b.addEventListener("click", () => { if (sendHosted && !hostedUnavailable) fillChat(q); else showGuide(q, a); });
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

  /* Hosted RescueMesh AI (main site only): server-side key via /api/chat,
     visitors need no key. Official BYOK agent below remains for conformance. */
  if (isMain) {
    const box = panel.querySelector(".chatbox-hosted");
    box.innerHTML = `<div class="hosted-head"><strong>RescueMesh AI</strong>
      <span class="chatbox-tag">Hosted · no key needed</span></div>
      <p class="small muted">Ask real-time questions about RescueMesh.
      Demo data is synthetic; safety decisions are deterministic code.</p>
      <div class="hosted-log" aria-live="polite"></div>
      <form class="hosted-form"><label class="sr-only" for="hosted-input">Message RescueMesh AI</label>
      <textarea id="hosted-input" rows="2" maxlength="2000" placeholder="Ask about the demo, safety, or peer sites…"></textarea>
      <button type="submit" class="btn accent">Send</button></form>`;
    const log = box.querySelector(".hosted-log"), form = box.querySelector(".hosted-form");
    const input = box.querySelector("#hosted-input"), history = [];
    const addMsg = (who, text) => { const d = document.createElement("div");
      d.className = "hosted-msg " + who; d.textContent = text; log.append(d);
      d.scrollIntoView({ block: "nearest" }); return d; };
    addMsg("ai", "Hi! I'm RescueMesh AI. Ask me how the rescue network, demo, or safety checks work.");
    sendHosted = (text) => { input.value = text; form.requestSubmit(); };
    form.addEventListener("submit", async (e) => {
      e.preventDefault(); const text = input.value.trim(); if (!text) return;
      input.value = ""; addMsg("user", text); history.push({ role: "user", content: text });
      const typing = addMsg("ai typing", "RescueMesh AI is typing…");
      try {
        const r = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ messages: history.slice(-12) }) });
        const data = await r.json().catch(() => ({}));
        typing.remove();
        if (!r.ok) throw new Error(data.error || "Hosted AI unavailable.");
        hostedUnavailable = false;
        statusPill.textContent = "RescueMesh AI · Online · no key needed";
        addMsg("ai", data.reply);
        history.push({ role: "assistant", content: data.reply });
        window.rmTrack && window.rmTrack("hosted_chat_used");
      } catch {
        typing.remove();
        hostedUnavailable = true;
        const preset = HELP.find(([q]) => q === text);
        if (preset) showGuide(...preset);
        const m = addMsg("ai", "Sorry — RescueMesh AI could not answer just now. Retry live chat or choose a quick prompt for a written guide.");
        const retry = document.createElement("button"); retry.type = "button";
        retry.className = "prompt-chip"; retry.textContent = "↻ Retry";
        retry.addEventListener("click", () => { retry.disabled = true; sendHosted(text); }); m.append(document.createElement("br"), retry);
        statusPill.textContent = "RescueMesh AI · reconnecting…";
      }
    });
  }
  if (!isMain) {
    const box = panel.querySelector(".chatbox-hosted");
    box.innerHTML = `<div class="hosted-head"><strong>RescueMesh AI</strong>
      <span class="chatbox-tag">Hosted · no key needed</span></div>
      <p class="small muted">Realtime AI chat runs on the main RescueMesh site.</p>
      <p><a class="btn accent" href="https://rescuemesh-coordinator.vercel.app/#assistant">Open RescueMesh AI</a></p>`;
  }
  if (!document.querySelector("#agent-app")) hostMount();
  if (location.hash === "#assistant") open(fab);
  if (location.hash === "#ai-settings") openSettings(fab);
})();
