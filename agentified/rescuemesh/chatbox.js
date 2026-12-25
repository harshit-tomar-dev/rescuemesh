/* RescueMesh AI chatbox — slide-over panel hosting the OFFICIAL runtime
   assistant mount (#agent-app). Live AI only via visitor BYOK key entered
   in the runtime's own AI model settings; guide answers below are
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
    ["How do I add my API key?", "Get a Mozilla Otari (recommended) or OpenRouter key, open this panel, tap ⚙ AI model settings in the assistant, choose the provider and paste the key there. It stays in your browser — never paste it in chat, code, or send it to anyone. No key? The labelled deterministic demo still works fully."],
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
      <span class="chatbox-status" role="status">Guide ready · add your key for live AI</span></div>
      <div class="chatbox-actions">
        <button type="button" class="chatbox-gear prompt-chip" aria-label="Open AI model settings to connect your Otari or OpenRouter key"><span aria-hidden="true">⚙</span> AI model settings</button>
        <button type="button" class="chatbox-close" aria-label="Close assistant panel">×</button>
      </div>
    </div>
    <p class="chatbox-keystrip">To use <strong>live AI</strong>: tap <strong>⚙ AI model settings</strong> above →
      <strong>Connect with Otari</strong> (or paste your Otari/OpenRouter key) → choose a model → save.
      Your key stays in your browser — never paste it in chat or code.</p>
    <div class="chatbox-body" data-lenis-prevent>
      <p class="chatbox-note">Specialised in RescueMesh. <strong>Guide</strong> answers are instant help
      content (not AI). <strong>Live AI</strong> chat below runs the official agent in your
      browser with your own Otari/OpenRouter key — synthetic demo data only.</p>
      <div class="prompt-chips chatbox-chips" role="group" aria-label="Quick prompts"></div>
      <div class="chatbox-guide" aria-live="polite"></div>
      <div class="chatbox-hosted"></div>
      <div class="chatbox-mount"></div>
    </div>`;
  document.body.append(panel);
  const chips = panel.querySelector(".chatbox-chips");
  const guide = panel.querySelector(".chatbox-guide");
  const mountSlot = panel.querySelector(".chatbox-mount");
  const statusPill = panel.querySelector(".chatbox-status");
  const gearBtn = panel.querySelector(".chatbox-gear");
  const keyStrip = panel.querySelector(".chatbox-keystrip");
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
    const input = panel.querySelector("#ns-input, textarea, input[type='text']");
    if (input) { input.focus(); input.value = text; input.dispatchEvent(new Event("input", { bubbles: true })); }
    else showGuide(text, "Live AI is still loading or needs your key first — tap ⚙ AI model settings in the assistant below, add an Otari/OpenRouter key, then paste this prompt.");
  }
  for (const [q, a] of HELP) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "prompt-chip"; b.textContent = q;
    b.addEventListener("click", () => { showGuide(q, a); if (!q.startsWith("How do I")) fillChat(q); });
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
        statusPill.textContent = /needs your|API key/i.test(t) ? "Guide ready · add your key for live AI"
          : /connected/i.test(t) ? "Live AI connected · your key, your browser"
          : /could not load/i.test(t) ? "Guide ready · live AI unavailable here" : "Loading live assistant…";
        keyStrip.hidden = /connected/i.test(t) && !/needs your/i.test(t);
      };
      sync(); new MutationObserver(sync).observe(status, { childList: true, characterData: true, subtree: true });
    }
  }
  function settingsFallback() {
    showGuide("⚙ AI model settings",
      "The live assistant could not load here (for example in a check-preview), so its settings cannot open on this page. "
      + "On the deployed/local RescueMesh site: tap Ask the Agent, then the ⚙ AI model settings button at the top of this panel — "
      + "it opens the official runtime settings, where you choose Connect with Otari (sign in at otari.ai and approve a key for this site) "
      + "or paste your own Otari/OpenRouter key, choose a model and Save and start. Your key is stored only in your browser by the "
      + "official runtime — never paste it in chat, code, or send it to anyone. Without a key, the labelled deterministic demo and Guide still work.");
  }
  function openSettings(from) {
    if (panel.hidden) open(from || gearBtn);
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
    (panel.querySelector("#ns-input") || panel.querySelector(".chatbox-close")).focus({ preventScroll: true });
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
      <p class="small muted">Ask real-time questions about RescueMesh, or create a support ticket.
      Demo data is synthetic; safety decisions are deterministic code.</p>
      <div class="hosted-log" aria-live="polite"></div>
      <form class="hosted-form"><label class="sr-only" for="hosted-input">Message RescueMesh AI</label>
      <textarea id="hosted-input" rows="2" maxlength="2000" placeholder="Ask about the demo, safety, peer sites, tickets…"></textarea>
      <button type="submit" class="btn accent">Send</button></form>
      <button type="button" class="prompt-chip hosted-ticket-btn">🎫 Create ticket</button>
      <form class="hosted-ticket" hidden>
        <label>Name (optional)<input name="name" maxlength="80" autocomplete="name"></label>
        <label>Contact email/phone (optional)<input name="contact" maxlength="120" autocomplete="email"></label>
        <label>Category<select name="category"><option>General question</option><option>Demo help</option>
        <option>Food listing</option><option>NGO / capacity</option><option>Transport</option>
        <option>Technical issue</option><option>Partnership</option><option>Other</option></select></label>
        <label>Priority<select name="priority"><option>Low</option><option selected>Normal</option>
        <option>High</option><option>Urgent</option></select></label>
        <label>Subject<input name="subject" maxlength="140" required></label>
        <label>Message<textarea name="message" rows="3" maxlength="3000" required></textarea></label>
        <button type="submit" class="btn accent">Submit ticket</button>
        <p class="hosted-ticket-status" role="status"></p></form>`;
    const log = box.querySelector(".hosted-log"), form = box.querySelector(".hosted-form");
    const input = box.querySelector("#hosted-input"), history = [];
    const addMsg = (who, text) => { const d = document.createElement("div");
      d.className = "hosted-msg " + who; d.textContent = text; log.append(d);
      d.scrollIntoView({ block: "nearest" }); return d; };
    addMsg("ai", "Hi! I'm RescueMesh AI. Ask me how the rescue network, demo, safety checks or tickets work.");
    const ticketForm = box.querySelector(".hosted-ticket");
    box.querySelector(".hosted-ticket-btn").addEventListener("click", () => {
      ticketForm.hidden = !ticketForm.hidden;
      if (!ticketForm.hidden) ticketForm.querySelector("[name=subject]").focus(); });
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
        addMsg("ai", data.reply); history.push({ role: "assistant", content: data.reply }); window.rmTrack && window.rmTrack("hosted_chat_used");
        if (data.suggestTicket) { ticketForm.hidden = false;
          addMsg("ai", "I opened the ticket form below — submit it and you'll get a ticket number."); }
      } catch (err) { typing.remove();
        addMsg("ai", (err.message || "Hosted AI unavailable here.") +
          " You can still use the Guide chips above, create a ticket below, or the BYOK agent further down."); }
    });
    ticketForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const status = box.querySelector(".hosted-ticket-status");
      const fd = Object.fromEntries(new FormData(ticketForm));
      fd.idempotencyKey = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()));
      fd.aiSummary = history.slice(-4).map((m) => m.role + ": " + m.content).join(" | ").slice(0, 500);
      status.textContent = "Submitting…";
      try {
        const r = await fetch("/api/tickets", { method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify(fd) });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error((data.errors || [data.error || "Ticket failed."]).join(" "));
        status.textContent = `✅ Ticket ${data.ticketNumber} created (status ${data.status}). Keep this number for follow-up.`;
        window.rmTrack && window.rmTrack("ticket_created"); ticketForm.reset();
      } catch (err) { status.textContent = "⚠️ " + err.message; }
    });
  }
  if (!document.querySelector("#agent-app")) hostMount();
  if (location.hash === "#assistant") open(fab);
  if (location.hash === "#ai-settings") openSettings(fab);
})();
