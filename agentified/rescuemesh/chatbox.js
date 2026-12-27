/* RescueMesh AI chatbox — hosted AI first (main site, /api/chat, no visitor
   key). Official BYOK runtime mount (#agent-app) is demoted to a collapsed
   Advanced section for Open Agentic Web conformance. Guide answers are
   deterministic help content, clearly labelled, never faked AI replies. */
(() => {
  const fab = document.querySelector(".ai-fab");
  if (!fab || document.querySelector(".chatbox-panel")) return;
  const agentName = fab.textContent.trim().replace(/^Ask the\s+/i, "").replace(/\s+Agent$/i, "") || "Rescue";
  const isMain = !document.querySelector(".primary-nav");
  const panel = document.createElement("section");
  panel.className = "chatbox-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "false");
  panel.setAttribute("aria-label", `Ask the ${agentName} Agent`);
  panel.hidden = true;
  panel.innerHTML = `
    <div class="chatbox-head">
      <div><strong>${agentName} Agent</strong>
      <span class="chatbox-status" role="status">${isMain ? "RescueMesh assistant" : "Guide ready · Ask RescueMesh"}</span></div>
      <div class="chatbox-actions">
        <button type="button" class="chatbox-close" aria-label="Close assistant panel">×</button>
      </div>
    </div>
    <div class="chatbox-body" data-lenis-prevent>
      <p class="chatbox-note">${isMain
        ? "<strong>Ask RescueMesh AI</strong> — ask anything, no API key or sign-in needed. Simulation data only; safety decisions are deterministic code."
        : "Instant <strong>Guide</strong> answers here. For realtime AI chat, use <strong>RescueMesh AI</strong> on the main site — no API key needed."}</p>
      <div class="chatbox-hosted"></div>
      <div class="prompt-chips chatbox-chips" role="group" aria-label="Quick prompts"></div>
      <div class="chatbox-guide" aria-live="polite"></div>
      <details class="chatbox-advanced">
        <summary>Developer tools · Open Agentic Web</summary>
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
        if (!isMain) statusPill.textContent = "Guide ready · Ask RescueMesh";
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
  function declinePending() {
    const pending = panel.querySelector('.ns-consent [data-d="decline"]');
    if (!pending) return false;
    pending.click();
    return true;
  }
  function close() {
    declinePending();
    clearInterval(settingsTimer); gearBtn.removeAttribute("aria-busy");
    panel.classList.remove("is-open");
    fab.setAttribute("aria-expanded", "false");
    document.documentElement.classList.remove("chatbox-open");
    const done = () => { if (!panel.classList.contains("is-open")) panel.hidden = true; };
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
      if (declinePending()) { e.preventDefault(); return; }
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
    panel.querySelector('.chatbox-head strong').textContent = 'RescueMesh assistant';
    statusPill.textContent = 'Simulation · read only';
    panel.querySelector('.chatbox-note').remove();
    const box = panel.querySelector('.chatbox-hosted');
    box.innerHTML = `<div class="hosted-head"><strong>Your rescue plan</strong><button class="chat-clear" type="button">New chat</button></div>
      <div class="local-model">
        <button type="button" class="prompt-chip" id="enable-local">Enable local AI</button>
        <span id="model-progress" role="status">Qwen · 429 MB from Hugging Face. Runs on this device. Desktop recommended.</span>
      </div>
      <div class="hosted-log" role="log" aria-label="Conversation" aria-live="polite"></div>
      <form class="hosted-form"><label class="sr-only" for="hosted-input">Ask about RescueMesh</label>
      <textarea id="hosted-input" rows="2" maxlength="2000" placeholder="Ask about your rescue…"></textarea>
      <button type="submit" class="btn accent">Send</button></form>
      <p class="chat-privacy">Plan answers stay here. Open questions may go to a hosted model. Leave out private details.</p>`;
    const log = box.querySelector('.hosted-log'), form = box.querySelector('form');
    const input = form.querySelector('textarea'), send = form.querySelector('button');
    const clear = box.querySelector('.chat-clear');
    const options = document.createElement('details');
    options.className = 'model-options';
    options.innerHTML = '<summary>Optional on-device AI</summary>';
    options.append(box.querySelector('.local-model'));
    box.after(options);
    box.insertBefore(chips, form);
    const history = [], deviceHistory = [];
    const reply = (source, text) => {
      const d = document.createElement('div');
      d.className = 'hosted-msg ' + (source ? 'ai' : 'user');
      if (source) {
        const label = document.createElement('strong');
        label.textContent = source;
        d.append(label);
      }
      d.append(document.createTextNode(text));
      log.append(d);
      log.scrollTop = log.scrollHeight;
      return d;
    };
    const load = options.querySelector('#enable-local');
    const progress = options.querySelector('#model-progress');
    let generator, loading = false;
    load.onclick = async () => {
      if (send.disabled || loading) return;
      loading = true;
      load.disabled = true;
      progress.textContent = 'Preparing model…';
      try {
        const module = await import('./js/generator.js');
        await module.start(percent => {
          progress.textContent = percent < 100 ? 'Downloading model · ' + percent + '%' : 'Starting model…';
        });
        generator = module;
        load.hidden = true;
        progress.textContent = 'Local AI ready · Qwen 0.5B · Messages stay on this device. AI can be wrong. Approval does not verify food safety.';
        statusPill.textContent = 'Local AI · Simulation';
        input.focus();
      } catch {
        progress.textContent = 'Model could not load. Check storage and connection or use the project guide.';
        load.disabled = false;
      } finally { loading = false; }
    };
    function reset() {
      history.length = deviceHistory.length = 0;
      log.replaceChildren();
      input.value = '';
      reply('Welcome', 'Ask about a batch, a kitchen or the next step. I’ll use the plan on this page.');
    }
    reset();
    clear.onclick = () => { reset(); input.focus(); };
    chips.replaceChildren();
    for (const question of ['Current status', 'What changed?', 'Why reject milk?', 'Can I dispatch?', 'Deadlines', 'Peer consent']) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'prompt-chip'; b.textContent = question;
      b.onclick = () => { if (!send.disabled) ask(question, true); };
      chips.append(b);
    }

    input.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
    });
    form.onsubmit = e => {
      e.preventDefault();
      if (!input.value.trim() || send.disabled) return;
      const text = input.value.trim(); input.value = ''; ask(text);
    };
    async function ask(text, quick = false) {
      if (/\b(?:sk-|AIza|ghp_|otari[_-])[\w-]{10,}|(?:password|secret|pickup code|api key)\s*[:=]/i.test(text)) {
        reply('Privacy', 'This looks like a private credential. I did not send it. Revoke any exposed provider key.');
        return;
      }
      send.disabled = clear.disabled = true;
      if (log.childElementCount === 1 && log.querySelector('strong')?.textContent === 'Welcome') log.replaceChildren();
      reply('', text);
      let fallback = 'Try Current status or open the command centre.';
      const waiting = reply('Checking', 'One moment…');
      try {
        const [{App}, helper] = await Promise.all([import('./app.js'), import('./js/assistant.js')]);
        const state = App.page.getState();
        fallback = helper.answer('Current status', state, () => App.page.checkDispatch({}));
        const local = (quick || !generator || /dispatch|deadline|status|pickup code|password|secret|approve/i.test(text)) && helper.answer(text, state, () => App.page.checkDispatch({
          demoOverride: document.getElementById('demo-override')?.checked === true
        }));
        if (!local && loading) {
          waiting.remove();
          reply('Downloading model', 'Please wait for Local AI ready, then send your question again.');
          input.value = text;
          return;
        }
        const device = local ? null : generator
          ? await generator.generate(text, state, deviceHistory, chunk => {
            waiting.firstChild.textContent = 'Local AI · Qwen';
            waiting.lastChild.textContent = chunk;
            log.scrollTop = log.scrollHeight;
          }) : await helper.deviceAnswer(text, state, deviceHistory);
        let result = local || device;
        if (!result) {
          const response = await fetch('/api/chat', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(33000),
            body: JSON.stringify({messages: [...history, {role:'user',content:text}].slice(-12), snapshot: helper.snapshot(state)})
          });
          if (!response.ok) throw new Error('Unavailable');
          result = (await response.json()).reply;
          if (typeof result !== 'string' || !result.trim()) throw new Error('Empty');
          window.rmTrack?.('hosted_chat_used');
        }
        waiting.remove();
        reply(local ? 'RescueMesh guide' : device ? (generator ? 'Local AI · Qwen' : 'On-device AI') : 'Hosted AI', result);
        // Never forward device-only conversations to a hosted model.
        if (!local) {
          const turns = device ? deviceHistory : history;
          turns.push({role:'user',content:text},{role:'assistant',content:result});
          turns.splice(0, Math.max(0,turns.length-10));
        }
      } catch {
        waiting.remove();
        if (!generator) {
          reply('RescueMesh guide', 'I couldn’t reach the language model. Here’s the current plan. ' + fallback);
          return;
        }
        const error = reply('Local model unavailable', 'Try a shorter question or choose a guide prompt.');
        const retry = document.createElement('button');
        retry.type = 'button'; retry.className = 'prompt-chip'; retry.textContent = 'Retry';
        retry.onclick = () => { if (!send.disabled) { retry.remove(); ask(text); } };
        error.append(document.createElement('br'), retry);
      } finally { send.disabled = clear.disabled = false; log.scrollTop = log.scrollHeight; }
    }
  }

  if (!isMain) {
    const box = panel.querySelector(".chatbox-hosted");
    box.innerHTML = `<div class="hosted-head"><strong>RescueMesh AI</strong>
      <span class="chatbox-tag">Hosted · no key needed</span></div>
      <p class="small muted">Realtime AI chat runs on the main RescueMesh site.</p>
      <p><a class="btn accent" href="https://rescuemesh-coordinator.vercel.app/#assistant">Open RescueMesh AI</a></p>`;
  }
  if (!document.querySelector("#agent-app")) hostMount();
  const question = document.getElementById('peer-question');
  if (question) {
    const preview = document.getElementById('question-preview');
    const prepare = document.getElementById('prepare-question');
    const feedback = document.getElementById('draft-status');
    question.onchange = () => { preview.textContent = question.value; feedback.textContent = ''; };
    question.onchange();
    prepare.onclick = async () => {
      prepare.disabled = true;
      feedback.textContent = 'Loading the browser agent…';
      open(prepare);
      panel.querySelector('.chatbox-advanced').open = true;
      // Let lazy runtime initialization finish. Never send a request on the visitor's behalf.
      for (let tries = 0; tries < 80 && !panel.hidden; tries++) {
        const input = panel.querySelector('#ns-input');
        if (input) {
          if (!input.value.trim()) {
            input.value = question.value;
            input.dispatchEvent(new Event('input', { bubbles: true }));
            feedback.textContent = 'Draft ready. Nothing has been sent.';
          } else {
            feedback.textContent = 'Kept your existing draft. Clear it before choosing a new question.';
          }
          input.scrollIntoView({ block: 'center', behavior: 'instant' });
          input.focus({ preventScroll: true });
          prepare.disabled = false;
          return;
        }
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      feedback.textContent = 'Draft not loaded. Check your connection and try again.';
      prepare.disabled = false;
    };
  }
  if (location.hash === "#assistant") open(fab);
  if (location.hash === "#ai-settings") openSettings(fab);
})();
