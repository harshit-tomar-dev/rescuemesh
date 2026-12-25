# RescueMesh — Architecture Checkpoint & Implementation Plan

**Status:** Phase 1–2 local implementation in progress (25 Dec 2026). Hosting decision by Harshit: **Vercel** (one GitHub monorepo, four Vercel projects). Nothing is deployed or conformance-passing yet; PASS only from actual checker output.
**Product:** RescueMesh — *Good food deserves another destination.* (Master-prompt tagline; the plain prototype currently says “Good food shouldn't wait.” — see Open Questions.)
**Deadline:** 11 January 2027, 21:30 IST.
**Official repo inspected as plain text:** `~/workspace/hackathon/agentic-web` (commit observed in prior context: `183e406`). No official code was run, copied, imported, built, tested, or git-inspected for this plan.

This document separates, as requested:

- **§A — Verified from official documentation** (repo-relative citations).
- **§B — Existing RescueMesh inventory and gaps.**
- **§C–§K — Proposed RescueMesh architecture** (our design decisions, not official requirements).
- **§L — Risks, conflicts, and open questions.**
- **§M — Optional enhancements**, separated from must-haves.

---

## A. Verified from official documentation

Sources read as plain text: `docs/worldwide_agentic_web_mvp_spec.md` (MVP Profile 0.3, 18 Nov 2026), `skills/agentify-website/SKILL.md`, `skills/agentify-website/references/{network_design,site_actions,linking,bundle_and_hosting,live_url_mode}.md`, `skills/agentify-website/runtime/README.md`, `conformance/README.md`, `conformance/judging.md`, the templates under `skills/agentify-website/templates/`, and the three agentified examples under `examples/` plus `examples/marrow_point_deployment.md`.

> **Correction to the master prompt:** there is **no `references/testing.md`** in the skill. The actual testing sources are `templates/tests/` (Node tests with DOM stand-ins + scripted model), “Test every action” in `references/site_actions.md`, “Check it” in `references/linking.md`, “Check without a key” in `references/bundle_and_hosting.md`, and `conformance/README.md` / `conformance/judging.md`.

### A.1 What an open agentic website is (spec)

- A site publishes a **data-only network definition** (Neuro SAN HOCON data model; JSON is a valid serialization, published resolved with no includes/substitutions/local paths) plus an **`agent-manifest.json`** indexing its networks (`docs/worldwide_agentic_web_mvp_spec.md` §1, §2, §3.3).
- The **browser runtime runs the network in the visitor's browser** (tab-scoped; no server-side agent runtime required). With visitor approval, one site loads a second site's published network and **runs it in the caller's browser** — peer networks are instantiated locally, **not** executed remotely on the peer's server (§1.1, §3.2). RescueMesh must describe it exactly this way.
- Minimum public files (§3.3): `agent-manifest.json` (networks with name/front_man/hocon, router metadata, peer policy), the resolved network definition (conventionally `<network>.network.json`), and `links.json` (peer-network link map; may be empty of bindings). Public artifacts need **CORS** so other origins can fetch them; production must be **HTTPS** (loopback HTTP only for local development).
- **Private context (`sly_data`) is deny-by-default** across site boundaries; only explicitly named fields may pass, via `allow` rules (§2.1, §3.2, §5). The delegated request text itself is ordinary input to the peer and is **not** filtered as private context.
- **Consent before contact:** an interactive runtime must identify the external origin/purpose and get approval before contacting third-party origins; remembered approval is scoped to the destination origin for the session (§3.2, §5).
- **BYOK:** visitor key stays in the caller's browser, is sent only to the selected router, never to peer sites, and must not appear in URLs, manifests, network files, prompts, action arguments, traces, or analytics. A loaded peer inherits the caller's router/model policy and cannot replace it (§4).
- **Bounded execution:** finite limits on composition depth, agent invocations, remote calls, concurrency, elapsed time; fail closed on invalid/unresolvable/unauthorized invocations; a write with unknown outcome must not be independently repeated (§3.1, §5).
- Cross-origin invocation of site-registered actions is an **extension**, not MVP conformance; the skill's bridge mechanism (A.4) is how the reference runtime does it.

### A.2 The agentify-website skill workflow (SKILL.md)

Verified workflow, which RescueMesh will follow per site:

1. **Inventory** the site (data, state, operations + undoability, not-supported list, external services), then a **checkpoint** with the user: proposed agents/tools/effects/partners, and for each shared read whether it returns only what the public page shows (→ suggest `"*"` in `callerOrigins`; otherwise exact origins).
2. **Design** the network per `references/network_design.md` (A.3).
3. **Copy** the site to an output folder (default sibling `<site>_agentified`) and copy `SKILL_DIR/runtime` into `<out>/runtime` **unchanged**. Never change the original site or runtime files.
4. **Expose operations** per `references/site_actions.md` (A.5): page script exports a page object (e.g. `App.page`); buttons/forms call the same methods; refusals return `{ok:false, reason}` without changing anything (a throw = “unknown outcome”); each irreversible operation has one read-only check it calls first; version counter for state not in arguments.
5. **Write network + manifest** from templates, then build (A.6). Never hand-edit generated files.
6. **Mount the assistant**: assistant section HTML + CSS into the page, `site.js` (from template) loaded as a module, `GREETING` + `DIALOGS` per irreversible action, page must still work if the assistant fails to boot, and any “nothing leaves this page” copy must be corrected (messages + page data the agent reads go to the visitor's LLM provider).
7. **Test**: copy `templates/tests/`, fill TODOs, add per-action tests; run build `--check` and `node --test "<out>/tests/*.test.mjs"`; serve with `serve_site.mjs`; `check_partner.mjs` per partner and on own network; console check without a key; optional live check with the user's own key entered in **⚙ AI model settings** (never pasted into chat).
8. **Report** with the exact items and limitations in SKILL.md step 8 (summarized in A.8).

Requirements: **Node.js 22+**, POSIX shell. The skill's `runtime/` is nsdeploy's runtime (Apache 2.0) with edits enabling `website_*` tools and partner calls on the caller's model/step limit; do not install/run nsdeploy or replace this copy (SKILL.md “What you need”; `runtime/README.md`).

### A.3 Network design rules (references/network_design.md)

- Start with **one front agent** listing every `website_*` tool. Add a specialist only for separate knowledge, separate system, separate workflow, or **separate permissions** (owning irreversible actions). Splitting by department alone is not a reason; each delegation costs extra model calls and the specialist cannot see chat history (only the `request` text).
- Each action in `actions.agentTools` must be listed as `website_<action>` in the `tools` of each agent that calls it; an agent gets no other website actions. The build adds toolbox agents for these names; do not define them manually.
- **Plain delegation** with a required string parameter named `request`; **not AAOSA** (roughly doubles model calls).
- **No `demo_mode`**, no fabricated facts; facts only from tool results + conversation; do not copy site data into instructions; list what the site cannot do; shared rules in `commondefs.replacement_strings` (a replacement string must not contain another placeholder); CRUSE rules on the front agent only.
- Instructions budget: keep each agent's expanded instructions under ~5,000 characters (build warns above); template grounding+CRUSE+partner rules already use ~3,550. One model call (system prompt + tool definitions) should stay under the template test's 16,000-character `CALL_BUDGET`.
- A partner agent site is a tool named by its **full network URL**, never a link slot. MCP servers are `{"url": ..., "tools": [...]}` and need CORS + origin in `allowed_peers`. Python/toolbox tools do not run in a static bundle (build fails).
- **Sample queries:** 4–6 in `metadata.sample_queries`, copied identically to the manifest (build fails if they differ); each must work standalone as a first message; include one the site must decline; partner queries may promise only what the partner can answer from here.
- Tool results last one turn; an irreversible action's description must tell the model to re-read version/fee in the same turn.

### A.4 Linking: peer calls, consent, bridge (references/linking.md)

This is the most consequential verified mechanism for RescueMesh, so it is stated precisely:

- **Network URL** = folder holding `agent-manifest.json` + network name, e.g. `https://partner.example/partner_network`. The caller fetches the partner's manifest, selects the exact network name, fetches the resolved network file + `links.json`, validates, and **runs the partner's front agent in the caller's browser**, on the visitor's router/key and the calling site's step limit. The partner receives **only the request text**: no chat history, no `sly_data`.
- **Consent card** appears **before any contact**, showing partner label (from caller's `link_labels`), host (without scheme), and the **first 140 characters** of the request; the partner receives the whole request, so requests must be kept under 140 characters. “Always allow” skips the card for that host until page reload. Same-origin partners get no card. Limit checks run before the card; policy checks after.
- **Limits per visitor message:** 4 partner calls, 1 per partner network, 24 agent calls, 90 s (checked when a call starts; dialog/consent time excluded). Nesting at most 5 deep. **No timeout on partner file fetches** — a partner that accepts but never answers leaves chat waiting until reload.
- **Declaring a partner:** exact network URL in the calling agent's `tools`; partner origin (with port) in manifest `allowed_peers`; `peer_policy.mode: "closed"`; top-level `link_labels` in the `.hocon` keyed by exact URL. Never `link_slots`; leave `linking.imports` empty. Keep template `partner_rules`; the read action named there must return the partner's page link (add the link to the page and expose its `href`).
- **What a peer can reach — bridge shared actions only.** A partner network never gets the calling page's actions. It gets only actions its **own** `bridge/bridge-actions.js` shares: `availability: "bridge"`, caller's origin or `"*"` in `callerOrigins`, name present in its own `actions.agentTools`, and `website_<name>` listed by the specific agent. Without shared actions, a partner answers only from its instructions (kinds of things it offers + “details are on its page”) — **it cannot report live capacity**.
  - **Shared reads** run in a hidden frame on the partner's origin, with **no page**: they must use the site's data/business code with a fresh store or its server, never visitor page state (basket, form, booking) or personal data. `callerOrigins`: exact origins by default; `"*"` only when the read returns only what the public page shows and the owner confirms. Note the bridge checks the origin of the **page the visitor is on**, so transitive calls check the original site's origin.
  - **Shared writes** (any `write`/`irreversible` bridge action) run in a **window on the partner's own origin**: chat asks with an Open button naming the partner; in the window the partner's form shows what will happen and collects visitor details (which never pass through an agent); `confirmsInWindow: true` skips the generic raw-arguments dialog; caller gets back only a reference + what was done. `callerOrigins` exact sites only, **never `"*"`**. The window starts a **fresh store** — with no server, the change lives only in that window (RescueMesh mitigation in §C.4). Action has 3 minutes from the call.
  - The build writes `bridge/action-bridge.html` + `bridge/agent-manifest.json` (do not edit); without the bridge, callers wait 10 s, prompt for a popup, and the network never runs. Do not send `X-Frame-Options`/`frame-ancestors` for `bridge/`.
- **Return values are text, not guaranteed structured JSON.** Partner answer arrives as `{"cruse":1,"text":...}` or a recognized failure prefix (“The user declined…”, “Skipped…”, “Error from tool…”, “Error from <host>…”, empty text = steps exhausted). Partner forms in a reply must never be shown. This directly constrains how structured offers reach the deterministic engine (§C.3).
- **Cost:** card's token estimate counts only the request; a partner call costs more (one test ≈2,500 tokens).
- **Local multi-origin serving:** different hostnames per site (`127.0.0.1`, `localhost`, `[::1]`) because on one hostname the runtime's key cookie reaches the partner. Commands in A.6.
- **CSP:** if the caller sends a Content-Security-Policy, allow each partner origin in `connect-src` and `frame-src`.

### A.5 Site actions (references/site_actions.md)

- `actions.agentTools` names become `website_<name>` tools for agents listing them. Registration fields: `name`, `description` (when to call, what to read first — rules live here, not in instructions), `inputSchema` (restricted JSON Schema subset: `type/properties/required/additionalProperties:false/items/enum/minimum/maximum/minLength/maxLength/minItems/maxItems/format:date|email/title/description/default/x-*`; depth ≤8; **no `pattern`**), `effect`, `availability` (omit = `local-only`; only local-only actions become `website_*` tools on the own page), `timeoutMs` (default 180000; timeout = `unknown`), optional `slyData {reads, writes}`, `execute(args, context)` returning JSON ≤64 KB, never `undefined`.
- **Effects:** `read` and `write` run **immediately with no dialog** in the patched runtime; only `irreversible` opens confirmation first. This is a known gap vs spec §3.1 (which asks to show writes before they run) and must be disclosed. When in doubt, choose `irreversible`. Irreversible tools are offered only when a confirmation callback exists (`site.js` provides the visitor dialog: question, sentence, readable details from the read-only check, exact call under “Technical details”, buttons named after what they do; refusal → no dialog, agent gets the reason).
- **Receipts:** `{status:"succeeded", result}` (result may be `{ok:false, reason}` refusal), `{status:"cancelled"}` (declined; nothing ran), `{status:"unknown"}` (threw/timed out; may have happened; **must not retry**). Schema failures run nothing and return a plain error string. Tool calls run one at a time, in order.
- **Private values:** `slyData` fields are kept out of model requests; action returns new values in result `sly_data`, runtime strips them before the model reads the result; `allow.to_upstream` shows the visitor a “Private to you” note; `allow.to_downstream` would pass to a partner (RescueMesh will not use this for address/phone/codes).
- Do not expose passwords, payment fields, file uploads, other people's records, or operations needing a server the static site does not have.
- Page-only facts (hours, policies, links) must be exposed through the read action, not copied into instructions. Dates returned in both machine and human form (model has no clock); amounts as displayed.
- **Import the page script by the same URL** the page loads (no `?v=`), or actions get a second copy of state. Mount the assistant on **one page only** — the page whose script the actions wrap; other pages link to `index.html#assistant` (bundle_and_hosting.md “Mounting”).

### A.6 Build, serve, check commands (SKILL.md, linking.md, templates)

```shell
# Build (writes <network>.network.json, bridge/action-bridge.html,
# bridge/agent-manifest.json, agent-mcp.json, .well-known/nsdeploy.json,
# .well-known/nsdeploy-agent.json; validates everything listed in SKILL.md step 5)
node SKILL_DIR/scripts/build_network.mjs <out>/<network>.hocon --manifest <out>/agent-manifest.json

# Check without writing
node SKILL_DIR/scripts/build_network.mjs <out>/<network>.hocon --manifest <out>/agent-manifest.json --check

# Node tests (quote the glob)
node --test "<out>/tests/*.test.mjs"

# Serve locally with CORS on public files (binds 127.0.0.1 unless --host)
node SKILL_DIR/scripts/serve_site.mjs <out> --port 8080
node SKILL_DIR/scripts/serve_site.mjs <site A> --port 8080 --open-as 127.0.0.1
node SKILL_DIR/scripts/serve_site.mjs <site B> --port 8081 --open-as localhost
node SKILL_DIR/scripts/serve_site.mjs <site C> --host ::1 --port 8083

# Partner check: as caller, and own network as callee (no --origin)
node SKILL_DIR/scripts/check_partner.mjs <partner network URL> --origin <this site's origin>
node SKILL_DIR/scripts/check_partner.mjs <this site's network URL>
```

Build validation includes: leftover `<...>`/`TODO`, demo mode, AAOSA, unreachable agents, agents with no model, oversized instructions, unsupported tools, unused/unlisted `website_*` tools, manifest mismatches, missing/misplaced bridge, partner URLs the runtime would refuse, partners without consent-card labels, sample-query mismatch between HOCON and manifest. Protocol name is **`nsdeploy`** (`runtime/README.md`), hence `.well-known/nsdeploy.json` and `nsdeploy-link/v1` / `nsdeploy-agent-mcp/v1` in the manifest template.

Template defaults verified in `templates/agent-manifest.json` + `templates/network.hocon`: `llm_router.base_url` and `byok_router` = `https://api.otari.ai/api/v1`, `mock:false`, model `alibaba/qwen3.8-flash`, `max_steps:12`, CRUSE v1 on, `peer_policy.mode:"closed"`, `deployment.mode:"static"`, `actions.version:1`, `actions.module:"./site-actions.js"`, `actions.bridge:"./bridge/action-bridge.html"`. `links.json` template is `{"version":1,"networks":{"<network_name>":{}}}` — partner URLs live in agent `tools`, not link slots.

### A.7 BYOK providers, hosting headers (bundle_and_hosting.md, runtime/README.md)

- Browser calls the LLM router directly; **router must allow CORS**. Verified working: OpenAI, OpenRouter, LiteLLM, hosted Otari; Anthropic via browser opt-in header unless the org refuses. Settings panel supports **Connect with Otari (US/EU)** and **Connect with OpenRouter** (OAuth PKCE, no app registration), key recognition (`otk_`, `otk_v1_eu_` → EU gateway, `sk-or-`), and Advanced settings for other provider URL/model. Pick a model that reliably makes tool calls.
- Key storage: origin-scoped localStorage; on `localhost`/`127.0.0.1`/`[::1]` also a 180-day host cookie readable by any local site on that hostname — use a low-limit key locally, delete setup + close tab afterwards. Any script on the caller origin can read the key: **load no third-party scripts**, deploy restrictive CSP, HTTPS in production.
- Publisher-funded router is possible (`llm_router.publisher_funded:true` + own proxy holding the key, with caps/rate limits) — optional, not planned for v1 (§M).
- **Static hosting headers** — serve with `Access-Control-Allow-Origin: *`: `agent-manifest.json`, `<network>.network.json`, `links.json`, `agent-mcp.json`, `.well-known/nsdeploy.json`, `.well-known/nsdeploy-agent.json`. Serve `runtime/sandbox-worker.js` with `Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'`. No `X-Frame-Options`/`frame-ancestors` on `bridge/`. Netlify-compatible `_headers` and Apache `.htaccess` forms are given in bundle_and_hosting.md “Static hosting”. Discovery files help only at domain root. Registries (NANDA Index, agentic-websites list) publish the site — leave to user/ask first.
- Examples confirm the pattern end-to-end: `examples/{guesthouse,harbor_tours,marrow_point_pizza}_agentified/` each contain manifest, `.hocon` + generated `.network.json`, `links.json`, `agent-mcp.json`, `bridge/` (harbor tours also `booking-window.js`/`cancel-window.js`/`saved-trips.js` shared writes), `runtime/`, `site.js`, `site-actions.js`, `tests/`, README with Linked-sites section; localhost partner URLs in examples must be replaced with HTTPS URLs + rebuild before hosting (`examples/marrow_point_deployment.md` shows a deployment build rewriting hostnames, partner URLs, bridge caller origins, and `_headers`).

### A.8 Conformance checker (conformance/README.md, judging.md)

- `node conformance/check_site.mjs https://your-site.example/` — **the same Stage 1 check judges run** (batch mode for judging). Node 22+ and Chrome/Chromium 120+; no npm packages.
- Two parts: **file check** (manifest, `links.json`, network files read as another origin would; HTTPS required except single-site loopback) and **page check** (headless Chrome drives the page; model requests answered from a script; **one real model request per site** when a `CONFORMANCE_<PROVIDER>_API_KEY` env var is set — key never enters the page; without a key the real request is skipped and PASS is still possible, stated in the result line).
- **It never contacts partner sites** and answers MCP calls itself. So a PASS does **not** prove peer interoperability — that needs `check_partner.mjs` + live consent-card checks (§I).
- It **calls the site's actions, irreversible included, with made-up values**; it blocks writes it can see but not every kind. Connect only to demo/test state, never real orders/bookings. Custom chat UIs may need `data-agent-check="input"` marks (the reference layout is found automatically).
- Options: `--origin`, `--timeout`, `--json`, `--files-only` (result is FAIL by design — not for judging), `--scripted-only`, `--local-site` (loopback page check), `--show-browser`, `--chrome`. Exit 0 PASS, 1 FAIL, 2 bad argument/check error.
- Checks include manifest/network CORS, router path, peer policy, network parse/data-only/agents/front-agent/model/references/peers/grounded-capability/private-context rules (`sly_data` `true`/`"*"` FAIL), secret scan of agent files, and page checks: page runs published network, real model accepts request, grounded capability actually called, irreversible actions ask first and nothing runs after “no”, partner contact asks first (WARN only), fake key goes only to the router and no key is baked into page scripts/HTML.
- Judging batch: HTTPS only, private/loopback addresses refused, DOWN sites rechecked once, results CSV + per-site reports. Keep the site up and free through judging.

### A.9 Known runtime limitations to disclose (SKILL.md step 8)

Static hosting only with the patched nsdeploy runtime; `write` actions run without prior display (spec gap; a model following text in a partner's answer could change page state unasked — mitigate by classifying anything consequential `irreversible`); partners get only bridge-shared actions; ≤4 partner calls/message, 1/partner, on visitor's key, costing more than the card estimate; unresponsive partner hangs chat until reload; consent card shows first 140 chars + host without scheme, “Always allow” per host until reload; subpath/hostname call-back quirks (redirect other hostnames to the canonical one); LLM provider must allow CORS; network file incl. instructions is public. Also: `live_url_mode.md` (companion assistant from a snapshot) is **not** applicable — RescueMesh has source and will publish on its own origins (source mode).


---

## B. Existing RescueMesh inventory and gaps vs master prompt

### B.1 What exists today (verified by reading the files)

Plain pre-agentification prototype, no external dependencies/CDNs/fonts/images, each site `index.html` + `styles.css` + `app.js` (ES module, `App.page` exported, buttons call the same methods — already shaped for site actions):

| Site | Page today | `App.page` methods | Pure logic exported |
|---|---|---|---|
| `sites/main/` (769-line `app.js`) | Hero, listing form, safety gate panel + countdown, match board (kitchens/riders), animated SVG route, timeline, confirm-dispatch dialog, presets (40 veg meals; expired refusal) | `getState`, `createListing`, `planRescue`, `checkDispatch`, `confirmDispatch` | `evaluateSafety`, `scoreNgos`, `scoreRiders`, `DEMO_NGOS`, `DEMO_RIDERS` |
| `sites/seva-kitchen/` | Capacity board (80 total / 20 reserved / 60 available), check-capacity form, reserve form + confirm dialog | `getState`, `checkCapacity`, `reserveCapacity` | `evaluateCapacity` |
| `sites/swiftseva-riders/` | Rider roster (Aarav motorbike 50 insulated ETA18; Meera bicycle 20 insulated ETA12; Rohan auto 80 no insulation ETA28), check + assign forms + confirm dialog | `getState`, `checkRiders`, `assignRider` | `evaluateRiders` |

Verified behaviors to preserve: deterministic safety gate (expired, unknown/undeclared allergens, unsealed, room/unknown temperature → refused with exact reasons, matching/dispatch blocked); explainable scoring with reasons/blockers; refusals return `{ok:false, reason, reasons}`; `getState()` never returns exact address/phone; confirmation dialog before dispatch/reservation/assignment; demo data labelled; responsive/accessibility basics (skip links, labels, `aria-live`, focus, reduced motion). Logic tests were previously reported **21/21**, but **no test files exist in the folder** — they must be recreated and preserved (§I.1). `PLAN.md`/`README.md` document the 3-site design, privacy model, and agentification TODOs. No agent files exist yet (no manifest/network/runtime/bridge/site-actions).

### B.2 Gaps vs the master prompt

1. **3 sites → 4 required.** No NGO Beta site. Main's `DEMO_NGOS` hardcodes three kitchens (Seva 60, Hope Tiffin Trust 25 veg-only, Annapurna Hall 80 non-veg-only) and `DEMO_RIDERS` duplicates SwiftSeva's roster — i.e. today's “matching” is against local arrays, exactly what the master prompt forbids as the final architecture. These become peer-published data (§C).
2. **Operation Evening Harvest not implemented:** no 25/10/5 batch breakdown, no Alpha 25 + Beta 15 split allocation (current `planRescue` picks one best NGO + one rider for the whole listing), no incompatible-offer demonstration as a peer response, no NGO-withdrawal Rescue Recovery, no failure-injection controls, no pause/resume/reset/retry controls.
3. **Data model too thin:** single listing (dish/meals/dietary/allergens/cooked/safe-until/area/sealed/temperature) — no batches, ingredients, vegan status, storage history/temperature records, safety-verification status, coordinates; NGO profile lacks allergen restrictions/receiving windows/storage detail; no offers, reservations with expiry, allocations, audit trail, idempotency keys, version counters.
4. **Safety semantics:** current “safe-until” conflates collection deadline with verified safe-use deadline; master prompt requires distinguishing them and never inferring safety from countdown alone (§F.3).
5. **Pages:** one page per site today. Missing landing/storytelling depth, restaurant portal as its own page, command centre, agent playground, network explorer (§G). NGO/volunteer portals exist in embryo as the peer sites.
6. **No agent layer at all:** no networks, manifests, runtime, BYOK chat, consent, bridge reads/writes, CORS/hosting, conformance run. No deployment, no Devpost registration confirmed, no Otari/OpenRouter key confirmed.
7. **Design system:** current warm terracotta/green prototype styling ≠ master palette (forest `#174D3B`, ivory `#F7F5EF`, sage `#DCE8DC`, charcoal `#202722`, orange `#E49A54`) and typography; no map (SVG route only), no routing service.
8. **Docs:** only `PLAN.md`/`README.md`/`TOMORROW.md`; master prompt requires `docs/` set (§H.4).

### B.3 Naming proposal (preserves identity, satisfies Alpha/Beta)

- **Seva Kitchen — NGO Alpha** (existing site identity kept; role label “NGO Alpha” in UI, consent label, docs). Network: `seva_kitchen_alpha`.
- **Hope Tiffin Trust — NGO Beta** (promoted from main's demo array to its own independent site; dairy-free vegetarian specialist, capacity 15). Network: `hope_tiffin_beta`. Annapurna Hall is retired as a fake listing; incompatibility is demonstrated genuinely by Beta rejecting the milk-containing standard batch (§C.5).
- **SwiftSeva Riders — Volunteer Transport** (existing identity). Network: `swiftseva_riders`.
- **RescueMesh main.** Network: `rescuemesh_coordinator`.

All organizations/people remain clearly labelled **synthetic demo data** until real partners onboard.

---

## C. Proposed architecture

### C.1 Four independently deployable sites, four origins

```text
https://rescuemesh.<host>/        RescueMesh main (restaurant + command centre)
https://seva-alpha.<host>/        Seva Kitchen — NGO Alpha
https://hope-beta.<host>/         Hope Tiffin Trust — NGO Beta
https://swiftseva.<host>/         SwiftSeva Riders — Volunteer Transport
```

Each origin publishes its own `agent-manifest.json`, resolved `<network>.network.json`, `links.json`, discovery files, `bridge/`, vendored unchanged `runtime/`, assistant chat with BYOK settings, and CORS headers on public agent files (§J). Main's network lists the three peer network URLs as tools; peers list no partner tools in v1 (they answer; they do not initiate), which keeps consent cards to one hop and avoids call-back quirks. Each peer is fully usable standalone (its own portal + assistant), proving independent publication rather than fake in-array agents.

**Execution model, stated honestly everywhere (UI copy, README, Devpost, video):** peer networks are fetched and **instantiated in the visitor's browser** under the MVP protocol, running on the visitor's router/key after consent. This is not server-side remote execution, and RescueMesh will not describe it as such. There is no RescueMesh server, database, or account system in v1; state is page memory + origin-scoped `localStorage` demo state, labelled as such.

### C.2 Where deterministic logic lives

- **Each peer site owns its truth:** capacity/dietary/allergen/window rules in Alpha/Beta core modules; vehicle/capacity/insulation/ETA rules in SwiftSeva core. The same pure functions power (a) the peer's own page, (b) its local site actions, and (c) its bridge shared reads/writes. No rule is copied into main.
- **Main owns coordination:** surplus batches, safety gate, allocation engine (batch→offer assignment, scoring, rejection reasons), recovery replanning, audit trail, dispatch confirmation. Allocation/safety decisions are deterministic JavaScript; the LLM orchestrates, explains, and transcribes — it never invents capacity, riders, acceptance, or safety facts, and the engine re-validates everything it is handed.
- **Shared code:** a small `shared/` source folder (data-model constants, allergen/dietary enums, offer schema validation, scoring primitives) copied into each deployable site at build time by our own packaging script (§H), so each origin is self-contained. The official runtime is never modified; our code wraps it only via templates (`site.js`, `site-actions.js`, `bridge/*`).

### C.3 How structured peer offers actually reach the engine (precise mechanism)

Verified constraint (§A.4): a peer call returns **agent text** (`{"cruse":1,"text":...}`), not a guaranteed structured object, and bridge reads are callable only by the peer's own agent, not directly by main's JavaScript. The design therefore has two layers, and does not pretend otherwise:

1. **Agent layer (official interoperability):** Main's front agent, after consent cards, calls each peer network with a short (<140 char), private-data-free request (e.g. “40 veg meals in 3 batches, pickup Indiranagar, collect by 21:00. Offer per batch?”). The peer front agent calls its bridge-shared read (`website_evaluate_capacity_offer` / `website_evaluate_transport_offer`), which runs the peer's deterministic rules in a hidden frame on the peer origin against its published demo state, and replies with per-batch accept/reject, quantities, windows, and reasons. Peer instructions require a compact, fixed-format summary (offer ID, per-batch quantities, expiry) to make transcription reliable.
2. **Engine layer (deterministic, provenance-labelled):** Main's agent records each peer reply through the schema-validated write action `record_peer_offer` (source network URL, offer ID, per-batch quantities, receiving window, expiry, rejection reasons). The engine validates arithmetic (no over-allocation, batch compatibility re-checked against declared allergens/dietary), marks the offer **“agent-reported — unverified until reservation confirms”**, and only then computes allocations. A fabricated or mis-transcribed offer cannot become a dispatch: final commitment requires step 3.
3. **Authoritative commitment (bridge shared writes):** To reserve, the agent calls the peer network again; the peer agent invokes its bridge write (`request_capacity_reservation` / `request_transport_assignment`), which opens a **window on the peer origin** showing the exact allocation for human confirmation. Only the returned reservation/assignment reference (never visitor-typed details) marks capacity as committed in main's audit trail. Main's own `confirm_dispatch` (irreversible, dialog) additionally requires all allocation lines to hold references, or an explicit local-demo override that is labelled as simulation.
4. **No-key deterministic demo mode:** Without an LLM key, the command centre still runs the full Operation Evening Harvest using local scenario fixtures, clearly labelled **“Deterministic demo simulation — no peer agents called. Add a key in AI model settings for live cross-site agent calls.”** This is page functionality, not network `demo_mode` (which the build forbids). Network Explorer may fetch peers' public manifests (CORS) to show genuine discovery/status/raw artifacts; that fetch is display-only and never presented as an agent call or an offer.

### C.4 State, persistence, and failure injection across origins

- Peer demo state (capacity, windows, withdrawn/unavailable flags, reservations) lives in a core store seeded from published demo data, persisted to that origin's `localStorage` so bridge frames/windows and later reads in the same browser see reservations and withdrawals. It is **per-browser demo state**, not a shared real-world ledger; copy says so. Reset controls restore the seed.
- **Withdrawal injection must change peer-origin state, not just main's UI:** “Trigger NGO Beta withdrawal” opens the Beta site (popup/link) with a scenario control that sets Beta's withdrawn flag on Beta's origin; main then re-asks Beta (new visitor message → fresh consent → bridge read sees withdrawn) and Rescue Recovery replans (§C.5). Main also offers a clearly-labelled local simulation of withdrawal for no-key mode. Same pattern for volunteer unavailability on SwiftSeva's origin.
- Main operation state (batches, offers, allocation versions, audit) persists in main-origin `localStorage` so refresh reproduces/continues the demo; “Reset operation” reseeds Operation Evening Harvest deterministically (times relative to start, as the prototype already does).

### C.5 Operation Evening Harvest + Rescue Recovery (signature flow)

Seeded, reproducible, labelled DEMO DATA:

- **Surplus:** 40 vegetarian meals in 3 batches — B1: 25 standard veg (milk, wheat declared); B2: 10 dairy-free veg; B3: 5 veg, declared ingredients/allergens (sesame). Sealed, hot-held, collection deadline and verified safe-use deadline distinct (§F.3), pickup area Indiranagar (demo coordinates), exact address/phone private page-only fields.
- **Alpha (Seva Kitchen):** total receiving capacity 40 across two windows; initial offer **25** (first window hot-holding limit), accepts B1. **Beta (Hope Tiffin):** capacity **15**, dairy-free only, rejects milk/peanut — accepts B2+B3 (15), **rejects B1 with allergen-restriction reason** (the incompatible-offer demonstration). **SwiftSeva:** Aarav (motorbike, 50, insulated) available; Meera (20) insufficient, Rohan (no insulation) ineligible — rejections shown.
- **Plan v1:** Alpha←B1 (25), Beta←B2+B3 (15), Aarav route pickup→Alpha→Beta (or per route calc), compatibility scores + reasons, approval queue. Human confirms reservations (peer windows) then dispatch (main dialog) — or, in the demo script, withdrawal strikes first:
- **Rescue Recovery:** Beta withdraws (peer-origin flag). Coordinator detects on re-ask (or simulated event in no-key mode), invalidates Beta's offer + any Beta reservation reference, computes unmet 15 (B2+B3), re-checks eligibility: Beta ineligible (withdrawn), Alpha re-asked for fresh capacity → Alpha offers second-window 15 for B2+B3 (dairy-free, cold-storage compatible), route recalculated to single drop, **Plan v2** generated with a diff (“what changed and why”), fresh human approval required. Original plan is never silently dispatched; dispatch button stays disabled until v2 approval + references.
- **Volunteer failure variant:** Aarav unavailable → re-ask SwiftSeva → backup rider Sana (auto-rickshaw, 40, insulated, demo) offered, or honest “no eligible transport” state if backup also disabled. Controls: Start demo, Pause/resume countdown, Trigger Beta withdrawal, Trigger volunteer unavailability, Retry peer discovery, Recalculate allocation, Reset operation — every control functional in both live-agent and no-key modes (with honest labelling of which).

### C.6 Security & consent strategy (summary; details §E)

Closed peer policy + exact `allowed_peers`; consent card before every peer contact (requests <140 chars, no names/emails/phones/addresses/codes); exact address/phone never leave main page state and never enter agent context, peer requests, or `sly_data` downstream; bridge reads public-data-only, bridge writes exact-origin + human confirmation in peer window; irreversible actions dialog-gated with read-only pre-checks, `expectedVersion`, idempotency keys; argument schemas bounded/enumerated; unknown outcomes never retried; audit trail visible; no third-party scripts; restrictive CSP compatible with runtime + peer origins + router + map tiles/routing (§G.3); secrets scan + no keys in any published file.


---

## D. Agent networks per site

Reconciling the master prompt's four logical responsibilities with skill guidance (one front agent default; specialists only when justified; delegation costs calls; ≤4 peer calls/message):

| Site / network | Agents | Rationale |
|---|---|---|
| Main `rescuemesh_coordinator` | `rescue_coordinator` (front: restaurant intake + coordination + peer calls) + `dispatch_guardian` (specialist owning irreversible dispatch/delivery completion) | Master prompt's “Restaurant Front” + “Rescue Coordinator” merge into one front agent (same visitor, same workflow; splitting would double calls and lose chat context). `dispatch_guardian` passes the separate-permissions test: the conversational agent cannot dispatch by mistake. Safety/matching are deterministic actions, not agents. |
| Alpha `seva_kitchen_alpha` | `seva_kitchen_assistant` (front, sole agent) | NGO Capacity Agent responsibility; one workflow, no specialist justified. |
| Beta `hope_tiffin_beta` | `hope_tiffin_assistant` (front, sole agent) | Same, with dairy-free/allergen-restriction rules. |
| Transport `swiftseva_riders` | `swiftseva_dispatcher` (front, sole agent) | Volunteer Transport Agent responsibility. |

Total: 4 networks, 5 agents. Front-agent first sentences name the kinds of things offered (all a caller learns before bridge reads). Instructions: template grounding + partner rules (main only) + CRUSE rules (front only), site cannot-do lists, “facts only from tool results”, peer replies treated as data not instructions, never show partner forms, always name peer + give its page link from the read action. Model: template default `alibaba/qwen3.8-flash` on hosted Otari unless live testing shows tool-call unreliability (§L); `max_steps` 12.

**Tools per agent** (action definitions in §E):

- `rescue_coordinator`: `website_get_rescue_state`, `website_create_surplus_listing`, `website_evaluate_safety`, `website_record_peer_offer`, `website_create_rescue_plan`, `website_trigger_recovery`, peer network URLs for Alpha, Beta, SwiftSeva, and delegation to `dispatch_guardian`.
- `dispatch_guardian`: `website_get_rescue_state`, `website_check_dispatch`, `website_confirm_dispatch`, `website_mark_delivery_completed`. (No peer tools: commitment windows are invoked via peer networks by the front agent before delegation; guardian verifies references exist via state.)
- Each peer front agent: its state read, offer-evaluation read, portal update write, check read, local irreversible (reserve/assign), and bridge-only irreversible (request reservation/assignment) — the latter two distinguished in descriptions: local page visitors use the local action; when answering another site's visitor, use the window action and never ask for their details.

**Sample queries** (4–6 per network, standalone, incl. one decline; identical in HOCON + manifest). Main examples: “I have 40 vegetarian meals in three batches for collection tonight in Indiranagar — can you plan a rescue?”; “Show the current rescue plan and why each kitchen was chosen.”; “NGO Beta withdrew — what is the revised plan?”; “Dispatch the approved rescue.”; decline: “Guarantee these meals are safe to eat tomorrow and book a paid courier.” Alpha/Beta/Transport queries cover capacity/compatibility, reservation/assignment ending in confirmation, and a decline (e.g. Beta: “Can you take 25 meals containing milk?” → honest refusal from rules; Transport: “Track the rider's live GPS.” → decline, no GPS exists).

## E. Site actions: effects, checks, idempotency, privacy

Conventions for all sites: schemas use only allowed keywords, `additionalProperties:false`, bounded numbers/strings, enums for IDs/allergens/dietary; refusals return `{ok:false, reason, field?}` changing nothing; business rules stay in core functions, `site-actions.js` only wraps; descriptions state when to call and what to read first in the same turn; results ≤64 KB, plain JSON copies, dates in ISO + human form. `write` = visible/undoable page-state change only (runs without dialog — disclosed limitation); anything committing, contacting, or hard to undo = `irreversible`.

### E.1 Main (`agentified/rescuemesh/`)

| Action | Effect | Wraps | Notes |
|---|---|---|---|
| `get_rescue_state` | read | `App.page.getState()` (extended) | Public state: batches (no exact address/phone), safety verdicts, recorded offers + provenance, current allocation + version, audit tail, peer page links, demo labels, today's date. Bridge-shared variant returns published demo-operation summary only (fresh frame cannot see visitor listing), `callerOrigins` = exact peer origins. |
| `create_surplus_listing` | write | `App.page.createListing(input)` (extended to batches) | Draft creation/edit; **schema excludes exact address/phone** — those are page-form-only private fields; description tells agent never to ask for them in chat. Safety refusal returns reasons, listing kept as refused draft. |
| `evaluate_safety` | read | `evaluateSafety(batch, now)` per batch | Argument-taking read; changes nothing; returns per-check verdicts + deadline semantics (§F.3). |
| `record_peer_offer` | write | `App.page.recordPeerOffer(input)` (new) | Schema-validated transcription of a peer reply (source URL enum, offer ID, per-batch qty, window, expiry, rejections). Engine validates arithmetic/compatibility; provenance = agent-reported/unverified. Duplicate offer ID → idempotent no-op returning existing record. |
| `create_rescue_plan` | write | `App.page.createRescuePlan()` (new; evolves `planRescue`) | Deterministic allocation over recorded offers + transport offer; returns allocation version, scores, reasons, unmet qty, route estimate. Refuses if safety gate fails or offers expired/withdrawn. |
| `trigger_recovery` | write | `App.page.triggerRecovery(event)` (new) | Marks offer invalid (withdrawal/unavailability as reported/simulated), recomputes unmet, prepares replan state; does not dispatch. Live mode still requires re-asking the peer for fresh offers. |
| `check_dispatch` | read | `App.page.checkDispatch()` (extended) | Read-only check for dispatch: safety re-evaluated at current time, allocation version current, all lines hold reservation/assignment references (or labelled demo override), deadlines feasible. Returns dialog summary or refusal. |
| `confirm_dispatch` | **irreversible** | `App.page.confirmDispatch({expectedVersion, idempotencyKey})` | Dialog via `site.js` DIALOGS + `reviewDetails` calling `check_dispatch`; stale version refused; idempotency key prevents double dispatch; result excludes exact address/phone; pickup code returned via `slyData` write (private note) + page timeline, never sent to peers. |
| `mark_delivery_completed` | **irreversible** | `App.page.markDeliveryCompleted({expectedVersion, idempotencyKey})` | Demo acknowledgement only, labelled as such; check = dispatched state + code match held privately. No claim of real-world delivery. |

Page-only (not agent tools): private address/phone entry, demo controls (start/pause/reset/failure injection popups), map interactions. Reset is deliberately not agent-callable.

### E.2 NGO Alpha & Beta (same shape, different data/rules)

| Action | Effect | Wraps | Notes |
|---|---|---|---|
| `get_ngo_state` | read | `App.page.getState()` (extended) | Public profile: capacity total/reserved/available, accepted categories/dietary, allergen restrictions, storage, receiving windows, withdrawn flag, demo label, page link. Bridge-shared (public-page facts). |
| `evaluate_capacity_offer` | read | `evaluateCapacityOffer(profile, request)` (evolves `evaluateCapacity`) | Per-batch accept/reject with quantities, window, offer ID + expiry, exact blockers. Bridge-shared; fresh-store + persisted demo state; this is what main's peer call actually grounds on. |
| `update_capacity` | write | `App.page.updateCapacity(input)` (new, portal) | NGO portal edits (capacity/windows/acceptance/withdrawn toggle); local-only, never bridge-shared. |
| `check_reservation` | read | `App.page.checkReservation(input)` (new) | Read-only check for both reservation paths. |
| `reserve_capacity` | **irreversible** | `App.page.reserveCapacity(input)` (extended: batches, expiry, idempotency) | Local page path; dialog; decrements capacity, issues code, reservation expires at stated time; duplicate idempotency key returns original. |
| `request_capacity_reservation` | **irreversible**, bridge-only | `bridge/reserve-window.js` | Peer-call path; exact `callerOrigins` (main origin only); opens Alpha/Beta window for human confirmation; returns reference + summary only. Name has no local-page action, per skill. |

### E.3 Volunteer Transport (SwiftSeva)

Mirror shape: `get_transport_state` (read, bridge-shared public roster summary — first names/vehicle/capacity/insulation/ETA/availability, no phone numbers), `evaluate_transport_offer` (read, bridge-shared; per-route feasibility, vehicle offer or blockers), `update_availability` (write, local portal incl. unavailable toggle), `check_assignment` (read), `assign_rider` (**irreversible**, local; evolves current method + idempotency/version), `request_transport_assignment` (**irreversible**, bridge-only window on SwiftSeva origin).

### E.4 Privacy: what crosses origins

- **To peers (request text, visible on consent card):** pickup **area** (not exact address), batch counts/dietary/allergens, collection deadline, destination area names. Never names, emails, phones, exact addresses, pickup/reservation codes, or visitor details.
- **From peers:** public capacity/vehicle facts, offer quantities/windows/reasons, reservation/assignment references. Window-typed visitor details never return to main's chat.
- **Never leaves main page:** exact address, phone (revealed only in main's rider panel after dispatch confirmation, as today; in a real deployment this would go to the assigned rider through their own channel — v1 demo states this limit plainly).
- `sly_data`: only pickup code (write on dispatch, `allow.to_upstream` for private note). No `allow.to_downstream` fields anywhere; conformance private-context rules name fields explicitly.
- BYOK key: only to visitor's router (§A.7); peer manifests cannot replace router; no third-party scripts that could read it.

## F. Data models and matching/safety rules

### F.1 Core entities (JSON shapes; IDs are enums where model-facing)

- **SurplusBatch:** `id, foodName, category, quantityMeals, servingCount, preparedAt, collectionDeadline, verifiedSafeUseDeadline|null, safetyVerification {status: verified|declared|unknown, basis, verifiedBy?, verifiedAt?}, ingredients[], allergens[] (enum incl. unknown), dietary {vegetarian, vegan}, storage {required, history[], temperatureRecords[]}, packaging {sealed, containerType}, pickup {area, coordinates (demo/public-area level), exactAddressPrivate (page-only), phonePrivate (page-only)}`.
- **NgoProfile:** `id, name, role (Alpha|Beta), location {area, coordinates}, capacity {total, reserved, available}, acceptedCategories[], dietaryAcceptance, allergenRestrictions[], receivingWindows[], storageFacilities[], confirmationStatus, withdrawn, demo:true`.
- **CapacityOffer:** `offerId, sourceNetworkUrl, ngoId, lines[{batchId, quantity, window}], rejections[{batchId, reasons[]}], issuedAt, expiresAt, provenance (agent-reported|simulated), status (offered|invalidated|reserved|expired)`.
- **Reservation:** `reference, ngoId, lines[], reservedAt, expiresAt, idempotencyKey, status (held|confirmed|expired|cancelled|invalidated)`.
- **Volunteer/Vehicle:** `id, firstName, vehicleType, capacityMeals, insulatedBox, serviceArea, etaMinutes, available, demo:true`. **TransportOffer** mirrors CapacityOffer with route legs. **Assignment** mirrors Reservation.
- **AllocationPlan:** `version, operationId, lines[{batchId, ngoId, quantity, offerId, reservationRef?}], transport {volunteerId, assignmentRef?, legs[{from,to,distanceKm,etaMinutes,routeSource}]}, scores[{subjectId, score, reasons[], blockers[]}], unmet[{batchId, quantity, reasons[]}], status (draft|awaiting-approval|approved|dispatched|recovered|completed), supersedesVersion?`.
- **AuditEvent:** `seq, at, actor (visitor|agent|peer|engine|system), type, summary, refs{}` — append-only, visible in command centre, contains no private fields.
- **RecoveryState:** `trigger, invalidatedOfferIds[], unmetBefore, unmetAfter, planVersionBefore/After, explanation`.

### F.2 Matching engine (deterministic, explainable)

Hard constraints first (any failure = ineligible with exact reason): safety gate pass per batch; allergen compatibility (batch allergens ∩ NGO restrictions = ∅; unknown allergens always refuse); dietary acceptance; capacity per window (no overflow, no double allocation across lines); receiving-window + collection-deadline feasibility incl. transport ETA and safety margin; vehicle capacity + insulation when temperature-sensitive; offer not expired/withdrawn. Then transparent scoring (capacity fit, dietary/allergen fit, distance, timing margin, storage fit) with per-factor reasons, extending today's `scoreNgos`/`scoreRiders` approach to batch→offer allocation (greedy by constraint tightness — most-restricted batch first — with full audit of alternatives rejected and why). Route feasibility: leg ETAs from routing (§G.3) or labelled estimates; arrival must precede window close and verified safe-use deadline minus margin.

### F.3 Safety semantics (master-prompt requirement)

- **Collection deadline** = latest pickup time the donor/operation sets. **Verified safe-use deadline** = time until which food safety is verified on a stated basis (preparation time + storage/temperature history + packaging). They are separate fields, separately displayed; countdowns label which is which.
- **Never infer safety from countdown alone.** Unknown/inadequate safety information (unknown allergens, unsealed, unsafe/unknown holding temperature, missing preparation/storage data, unverified status where verification is required) blocks allocation with exact reasons — extending today's gate, not weakening it.
- All demo safety records visibly labelled **synthetic demonstration data**; UI copy states RescueMesh does not certify real food safety and real deployment requires partner food-safety processes.


---

## G. Pages, components, and stack

### G.1 Reconciling 7 requested pages with the official architecture

Verified constraint: assistant mounts on **one page per site** (the page whose script actions wrap); other pages link to it. Proposed mapping — 7 experiences, 4 origins:

| Master page | Where it lives |
|---|---|
| 1 Landing | Main `index.html`: brand, storytelling, how open agentic web works, animated network visualization (SVG, reduced-motion safe), honest impact/demo metrics, peer site cards with live manifest status, demo launch → command centre, footer with network/docs links. |
| 2 Restaurant Portal | Main `restaurant.html`: batch creation form (incl. private address/phone fields), inventory, safety declarations; draft persists same-origin to command centre. Links to assistant. |
| 3 NGO Portal | Alpha + Beta sites' `index.html` (each independent): capacity management, acceptance/restrictions, windows, offers/reservations, withdrawn toggle, own assistant. |
| 4 Volunteer Portal | SwiftSeva `index.html`: availability, vehicles, capacity, service area, assignments, own assistant. |
| 5 Rescue Command Centre | Main `command.html` (flagship; assistant mounted here): operation status, countdowns, quantities, peer discovery status, agent activity/audit feed, NGO/transport cards, allocation + compatibility, map/routes, approval queue, delivery status, demo/failure controls. |
| 6 Agent Playground | Section of `command.html` (same mount): BYOK settings, chat, consent cards, delegation/tool visibility via runtime agents panel + developer log, structured result/audit inspection, network JSON links. “Network selection” = links to each peer's own playground/assistant (runtime runs one published network per site; arbitrary network switching is not an official capability — flagged §L). |
| 7 Network Explorer | Main `network.html`: fetches each peer's public manifest (CORS) — agents, network names, front agent, peer URLs, capabilities, connection/consent status, last interaction (from main audit), raw artifact links (`agent-manifest.json`, `.network.json`, `links.json`, discovery files). Fetch failure shown honestly. |

Every visible button has a meaningful action; no placeholder/empty pages; usable without an API key (deterministic demo + setup guidance); mobile + desktop; accessible contrast/focus/labels/`aria-live`; assistant failure leaves page fully usable.

### G.2 Stack decision (honest evaluation)

**Recommended: vanilla HTML/CSS/ES modules, no build step** — matching the official examples (“plain HTML, CSS and JavaScript modules with no dependencies or build step”) and preserving existing functionality.

- **Tailwind CSS / Framer Motion:** rejected for v1. CDN scripts are third-party JavaScript on the origin holding the visitor's BYOK key (bundle_and_hosting.md: “Load no third-party scripts”); a build step adds failure modes against conformance page checks and the one-page mount/module-identity rules, for visual benefit achievable with a disciplined CSS design system (master palette, spacing/type scales, cards, transitions, `prefers-reduced-motion`). Editorial serif + Manrope/Inter via **system font stacks** (Georgia/serif display; system-ui sans) — no external font requests, no privacy/CORS/CSP complications. Self-hosted subset fonts only as optional enhancement with licence check.
- **Lucide icons:** inline SVG paths (hand-placed, `currentColor`), no icon-font/script dependency; include licence attribution in repo/docs.
- **Leaflet + OpenStreetMap:** Leaflet as CDN script has the same BYOK-origin problem; vendoring pinned Leaflet is possible but adds large third-party code + tile requests (privacy, attribution, CSP `img-src`, offline failure states). **Recommended v1:** custom SVG map over real demo coordinates with route geometry from OSRM (below), markers/legs/stages, progressive reveal on allocation. Leaflet (vendored, pinned) listed as optional enhancement if time remains after conformance passes.
- **OSRM routing:** fetch-only (no script), sends only demo/public-area coordinates, timeout + error state, fallback to straight-line legs labelled **“estimated — routing unavailable”** with distance/ETA labelled as estimates. Never claim GPS/live tracking; distinguish calculated route vs simulated progress. CSP `connect-src` must allow the routing origin; if CSP/availability proves troublesome, ship labelled estimates only.
- Design tokens: forest `#174D3B` (also `--ns-primary`/`theme.primary`; verify ≥4.5:1 with white), ivory `#F7F5EF`, sage `#DCE8DC`, charcoal `#202722`, orange `#E49A54` (accent; check contrast before use behind white text — darken for `--ns-accent` if needed). Avoid generic AI-dashboard/neon/glassmorphism/gradient excess per master prompt.

### G.3 CSP / third-party implications

Restrictive CSP allowing: self scripts/styles, LLM router(s) in `connect-src`, peer origins in `connect-src`+`frame-src`, OSRM in `connect-src`, map tiles in `img-src` only if Leaflet option taken. Runtime Trusted Types policy `agentify-website` if `require-trusted-types-for` is sent. Verify chat/forms/dialogs/consent under CSP in browser before claiming it (§I). No analytics/trackers.

## H. Exact files that will change or be created

### H.1 Layout decision

**Preserve `sites/` untouched** as the plain-prototype backup/source (skill rule: never change the original site). Build deployable agentified copies under `agentified/` (skill default is sibling `<site>_agentified`; a single `agentified/` tree with four site folders is chosen for deployment clarity — each folder is still a self-contained static site root). Existing `PLAN.md`/`README.md`/`TOMORROW.md` stay; `README.md` is updated at release to describe both trees. Nothing under `~/workspace/hackathon/agentic-web` is modified; official files are copied from it only in the implementation phase under Harshit's approval.

```text
rescuemesh/
  IMPLEMENTATION_PLAN.md        (this file)
  PLAN.md  README.md  TOMORROW.md   (existing; README updated at release)
  sites/                       PRESERVED plain prototype — untouched
    main/  seva-kitchen/  swiftseva-riders/   (index.html, styles.css, app.js each)
  shared/                      authored source, copied into each site by packaging
    model.js  safety.js  matching.js  offers.js  audit.js  demo-data.js
  agentified/
    rescuemesh/                main site root (deployable)
    seva-kitchen-alpha/        NGO Alpha site root
    hope-tiffin-beta/          NGO Beta site root (new)
    swiftseva-riders/          Volunteer Transport site root
  docs/                        PRD.md ARCHITECTURE.md AGENT_NETWORK.md
                               NETWORK_PROTOCOL.md SAFETY.md DESIGN_SYSTEM.md
                               TESTING.md DEPLOYMENT.md DEMO_SCRIPT.md
  tests/
    regression/plain-prototype.test.mjs   (recreated 21-test baseline, §I.1)
    unit/  interop/            (cross-site suites, §I)
  scripts/
    package_sites.mjs          (copies shared/ + runtime, stamps peer URLs)
    check_all.mjs              (build --check + tests + partner checks wrapper)
  kit/                         OPTIONAL (§M), only after must-haves pass
```

### H.2 Per-site files (×4, names exact; `<network>` per §B.3)

Authored (we write/edit):
- Pages: main `index.html`, `restaurant.html`, `command.html`, `network.html`; peers `index.html` (+ `network.html` info section/page if needed). Assistant section markup (from `templates/assistant-section.html`, filled) on main `command.html`, peers `index.html`; `<script type="module" src="site.js">` there; other pages link to assistant anchor.
- `styles.css` (existing styles evolved to design system + `templates/assistant.css` appended, `--ns-*` set to palette).
- `app.js` (page object/core wiring, evolved from prototype copy; peers similarly; Beta new) + `js/` modules as needed (`js/store.js`, `js/map.js`, `js/explorer.js` main only) + copied `shared/*.js`.
- `site.js` (from `templates/site.js`: GREETING, DIALOGS, reviewDetails per irreversible action).
- `site-actions.js` (from `templates/site-actions.js`: §E actions wrapping `App.page`).
- `<network>.hocon` (from `templates/network.hocon`: agents §D, link_labels main only), `agent-manifest.json` (from template: brand, network, router, allowed_peers, peer_policy closed, theme, linking, actions.agentTools), `links.json` (empty bindings).
- `bridge/bridge-actions.js` (from template: shared reads §E, callerOrigins) + `bridge/reserve-window.js` / `bridge/assign-window.js` (from `templates/bridge/write-window.js`) on peers.
- `tests/agentified.test.mjs` + `tests/scripted_model.mjs`, `tests/stub_*.mjs` (from `templates/tests/`, TODOs filled) + site-specific test files.
- `README.md` per site (run command, file list incl. `bridge/`, data-flow disclosure, key hygiene, network URL, Linked-sites section for main).
- `vercel.json` (Vercel headers form, §J) — authored deployment config.

Generated by `build_network.mjs` (**never hand-edit**; change HOCON/manifest and rebuild):
- `<network>.network.json`, `agent-mcp.json`, `.well-known/nsdeploy.json`, `.well-known/nsdeploy-agent.json`, `bridge/action-bridge.html`, `bridge/agent-manifest.json`.

Copied unchanged:
- `runtime/` (entire skill runtime folder, byte-identical; verified by hash in packaging script).

### H.3 What changes in existing files

Only in the **copies** under `agentified/`: main `app.js` gains batches/offers/allocation/recovery/audit/versioning (preserving safety/matching behavior + refusal shapes); Seva `app.js` gains profile/windows/withdrawn/reservation expiry; SwiftSeva `app.js` gains backup rider/availability/assignment idempotency; all `index.html`/`styles.css` gain design system + assistant mount + honest copy (demo labels, data-flow disclosure, peer links with `href` exposed to read actions). `sites/` originals: **no changes**. Root `README.md`: updated at release. `PLAN.md`: superseded by this plan + `docs/`; left as history unless Harshit asks to update.

### H.4 Docs and submission assets

`docs/PRD.md, ARCHITECTURE.md, AGENT_NETWORK.md, NETWORK_PROTOCOL.md, SAFETY.md, DESIGN_SYSTEM.md, TESTING.md, DEPLOYMENT.md, DEMO_SCRIPT.md` (master-prompt list) + root `README.md` with problem/solution/architecture/agent network/public + peer links/install/env (build-time only; no private credentials)/testing/conformance results (actual outputs only)/screenshots/limitations. Screenshots + Devpost text + video script under `docs/` or `submission/` (decide at release phase; video itself on YouTube, Harshit's voice).

## I. Testing and conformance strategy

### I.1 Preserve/recreate the 21 logic tests

Test files were not preserved, so Phase 2 first recreates a named 21-test baseline in `tests/regression/plain-prototype.test.mjs` importing pure functions from preserved `sites/*/app.js` (safety refusals: expired/unknown allergens/unsealed/room-temp/unknown-temp; matching eligibility/blockers; dispatch flow + double-dispatch refusal; address/phone privacy in `getState`; expired preset refusal; NGO capacity/reservation decrement; rider assignment/refusals), runs it, and records the actual result. Agentified copies must keep equivalent behavior tests green; any intentional behavior change updates tests with rationale in `docs/TESTING.md`. No claim of “21/21” until the recreated suite actually passes.

### I.2 Unit / agent / interoperability / UI tests

- **Unit (Node, deterministic, injected clock):** allergen/dietary compatibility, capacity/window/deadline validation, batch allocation arithmetic + no-double-allocation, scoring reasons, route feasibility, duplicate/idempotency, safety rejection incl. deadline-semantics cases, recovery replanning (Beta withdrawal → Alpha second window; volunteer unavailable → backup/none), invalid peer-offer transcription rejection.
- **Agent (template tests per site):** network/manifest validity, actions registered local-only/bridge as intended, scripted-model read/write/irreversible flows, dialog content + refusal-no-dialog, stale `expectedVersion`, decline changes nothing, partner-action dialog separation, consent-card focus, call-budget, sample-query/decline grounding, no private strings in any model-visible result (scan for address/phone/codes).
- **Interoperability:** `check_partner.mjs` main→each peer and each peer as callee (no `--origin`); local four-origin serving (§J.2); browser checks: consent card before any peer fetch (Network panel / `serve_site --log`), decline → honest answer + peer link, allow → peer answer grounded in bridge read, reservation/assignment windows confirm/cancel, CORS failure and missing-peer/invalid-network handling (point a test build at a broken peer), withdrawal flag on Beta origin reflected on re-ask.
- **UI:** restaurant creates batches; command centre discovery/allocation/approval/delivery states; incompatible rejection displayed; recovery diff + fresh approval enforced (dispatch disabled pre-approval); no-key demo labelling; keyboard/focus/mobile layouts; every button exercised.
- **Official checks, repeatedly:** per site `build_network.mjs --check`, `node --test`, then conformance locally (`node conformance/check_site.mjs http://127.0.0.1:<port>/ --local-site`, Chrome 120+) and against each deployed HTTPS URL (main is the submitted URL; peers checked too). `--files-only` used only as a diagnostic (FAIL by design). Record exact commands + outputs in `docs/TESTING.md`/README; PASS claimed only from actual output. Remember checker never contacts partners and calls irreversible actions with made-up values — demo state only.
- **Live-key check:** Harshit enters his own Otari/OpenRouter key in each site's ⚙ AI model settings (never in chat), runs sample queries + full Evening Harvest + recovery; verify consent, grounding, windows, dialogs, cost/limits. Localhost key-cookie hygiene per §A.7.

## J. Deployment architecture

### J.1 Hosting

**Decided by Harshit: Vercel — one GitHub monorepo, four independently deployable Vercel projects**, each Root Directory = one `agentified/<site>` folder, framework preset Other (static), no build command. Distinct `*.vercel.app` origins (or custom subdomains), HTTPS by default. **GitHub Pages not used:** no custom-header control. Hosting/GitHub accounts must be Harshit's. No server, no secrets in deployment; peer-URL stamping is build-time and public.

`vercel.json` per site (implemented; exact public file list from bundle_and_hosting.md): CORS `Access-Control-Allow-Origin: *` + `Cache-Control: public, max-age=0, must-revalidate` only on `/agent-manifest.json`, `/<network>.network.json`, `/links.json`, `/agent-mcp.json`, `/.well-known/nsdeploy.json`, `/.well-known/nsdeploy-agent.json`; `Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'` on `/runtime/sandbox-worker.js`. No framing denial on `bridge/`; write permissions are not weakened (bridge writes keep exact caller origins in code).

### J.2 URL placeholders and the production rebuild step

Peer URLs appear in: main `<network>.hocon` (`tools` + `link_labels`), main `agent-manifest.json` (`allowed_peers`), peers' `bridge/bridge-actions.js` + write-window `callerOrigins`, page peer links, READMEs. Local values (four hostnames; fourth needs verification that `serve_site.mjs --host 127.0.0.1` binds as expected — linking.md documents three hostnames):

```text
main   http://127.0.0.1:8080/rescuemesh_coordinator
alpha  http://localhost:8081/seva_kitchen_alpha
beta   http://[::1]:8082/hope_tiffin_beta
riders http://127.0.0.1:8083/swiftseva_riders   (verify; fallback: distinct port + no-key tests only)
```

Before hosting: replace every localhost peer URL/origin/label with production HTTPS equivalents, **rebuild each network** (`build_network.mjs` without `--check`), re-run `--check`, tests, `check_partner.mjs` on production URLs, then conformance on all four deployed URLs. `scripts/package_sites.mjs --origins scripts/origins.production.json` stamps final Vercel origins into authored files only, then networks are rebuilt so generated files regenerate (see docs/DEPLOYMENT.md). Canonical hostname only; redirect `www`/aliases to it (call-back quirk, §A.9).


---

## K. Prioritized schedule to 11 Jan 2027, 21:30 IST

Phases are sequential with exit criteria; conformance runs from Phase 4 onward, not just at the end. Target: submitted by **9 Jan**, buffer for fixes/rechecks, sites kept live through judging.

| Phase | Dates (IST) | Work | Exit criteria |
|---|---|---|---|
| 1 Research/architecture | 25–26 Dec | This checkpoint; Harshit decisions (§L) | Plan approved; naming/hosting/map/write-model decided |
| 2 Foundation + regression | 26–27 Dec | `agentified/` copies, design system, shared core, recreated 21-test baseline | Plain sites untouched; baseline suite result recorded; copies run standalone |
| 3 Core websites | 27–29 Dec | Batches, portals, command centre, explorer, Evening Harvest + recovery (no-key mode), map/route fallback | Full demo flow works without key, labelled simulation; unit tests green |
| 4 Agent networks | 29–31 Dec | HOCON/manifests/actions/bridge per site, runtime copied unchanged, build + template tests, local 4-origin partner checks | `build --check` clean ×4; `check_partner` clean both directions; local conformance run recorded |
| 5 Interoperability live | 31 Dec–2 Jan | Harshit key in settings; live peer calls, consent, windows, withdrawal across origins; fix grounding/transcription | Evening Harvest + recovery completed via genuine peer calls; evidence logged |
| 6 Deploy | 2–3 Jan | Harshit hosting account; 4 origins, headers, production URL rebuild, deployed partner + conformance checks ×4 | Public URLs live; checker outputs recorded (PASS only if actual) |
| 7 Polish/docs | 3–6 Jan | Design pass, accessibility/mobile, docs set, README, screenshots | Docs complete; no placeholder buttons; demo repeatable after refresh |
| 8 Submission assets | 6–8 Jan | Devpost text, <2 min YouTube demo (Harshit's own voice, no AI narration, no protected material), Otari feedback lines if Otari used | Video public; description/screenshots ready |
| 9 Submit + buffer | 8–11 Jan | Submit by 9 Jan; re-run conformance; keep sites up/free through judging (to ~18 Jan) | Submitted before 11 Jan 21:30 IST; URLs verified from outside |

**Needs Harshit:** decisions in §L; hosting account (create/connect, approve deploys); Devpost registration; Otari and/or OpenRouter account + key entered only in site settings/provider pages (never chat) + Otari account email/feedback if Otari used in submission; demo video in his own voice; final submit tap. **Cynthia does alone:** all code, tests, docs, packaging, checks, screenshots prep, Devpost draft text — reporting verified results with caveats, per his standing preference.

## L. Risks, conflicts, and open questions

### L.1 Master-prompt requirements that conflict with official skill/runtime (conforming alternative chosen)

1. **`references/testing.md` does not exist** → use actual sources (§A header).
2. **Tailwind/Framer Motion/Lucide-as-library/Leaflet CDN** vs “load no third-party scripts” on the BYOK origin + static/no-build examples → vanilla modules + CSS design system + inline SVG + custom SVG map (§G.2). Leaflet only vendored/pinned as enhancement.
3. **7 pages each with agent features** vs assistant mounts on one page per site → command centre + playground combined; other pages link to assistant (§G.1). “Network selection” in playground cannot arbitrarily switch networks; peer links instead.
4. **“Structured peer responses”** vs peer replies being agent text → fixed-format peer summaries + schema-validated `record_peer_offer` + authoritative reservation windows (§C.3). No invented protocol behavior.
5. **Expiring reservations / idempotency / audit as real-world guarantees** vs static hosting, fresh-store bridge windows, no server → per-browser demo persistence, honestly labelled; real deployment needs partner backends/MCP (future work, stated in README).
6. **Write actions with prior display** (master §7 / spec §3.1) vs runtime running `write` immediately → consequential actions classified `irreversible`; writes limited to visible/undoable drafts; limitation disclosed.
7. **Negotiation loops** vs ≤4 peer calls/message, 1/partner, 90 s → one ask per peer per message; recovery is a new message/turn; deterministic engine does allocation math locally.
8. **Live map/routing/GPS** vs no tracking exists + external routing dependency → calculated routes or labelled estimates only; no GPS claims.
9. **Impact metrics** vs no real donations → demo-operation metrics only, honestly labelled; no fabricated impact.

### L.2 Top risks & mitigations

- **Stage 1 conformance failure** (CORS/headers, manifest/network errors, page-check chat detection, secrets scan): official runtime/templates unchanged, build `--check` + local conformance from Phase 4, deployed checks ×4, buffer days. Checker never contacts partners → separate interop evidence (§I.2).
- **Model unreliability** (tool calls, offer transcription, partner-rule following): small networks, short instructions, deterministic validation, reservation-window authority, live testing with chosen model; fallback model/provider decision before video.
- **Consent/limit friction in demo** (3 cards, 140-char requests, 90 s): script demo around it — consent is a feature to show; requests pre-written short; “Always allow” explained, not hidden.
- **Cross-origin state confusion** (withdrawal/reservations per-browser): peer-origin toggles via popup flow, reset controls, copy explaining demo state; rehearse exact judge path.
- **Hosting/header mistakes** (bridge framing blocked, stale cache, wrong peer URLs): packaging script stamps URLs, `vercel.json` checklist, production `check_partner` + conformance, canonical hostname redirects.
- **Scope creep** (7 pages × 4 sites + docs + video): phase exit criteria, kit/Leaflet/publisher-funded router explicitly optional, submit-by-9-Jan buffer.
- **Safety/privacy overclaim:** deadline semantics, synthetic-data labels, private-field isolation tests, no real dispatch claims.

### L.3 Open questions for Harshit (few, with recommendations)

1. **Naming/tagline:** Seva Kitchen = NGO Alpha, Hope Tiffin Trust = NGO Beta, SwiftSeva = Transport; tagline “Good food deserves another destination” (master) vs current “Good food shouldn't wait”? *Recommend: accept naming; adopt master tagline everywhere for consistency.*
2. **Hosting: DECIDED — Vercel**, one GitHub monorepo, four projects (Root Directory per site). Needs Harshit's GitHub/Vercel accounts at deployment phase.
3. **Map:** custom SVG map + OSRM-with-fallback (recommended) vs vendored Leaflet + OSM tiles? *Recommend custom SVG for conformance/security; revisit only if time remains.*
4. **Commitment model:** bridge shared-write reservation windows (recommended, authoritative + human-confirmed) vs read-only offers + local confirmation only (simpler, weaker interoperability story)? *Recommend shared writes.*
5. **Shared-read `callerOrigins`:** `"*"` for peer public capacity/vehicle reads (only public-page facts; enables any future caller) vs exact main origin only? Main's state read stays exact-origin either way. *Recommend `"*"` for Alpha/Beta/SwiftSeva public reads, exact origins for all writes and main.*
6. **LLM provider for live demo:** Otari (template default; submission then needs Otari email + feedback lines) and/or OpenRouter backup? *Recommend Otari primary to match template/conformance key path, OpenRouter as backup; keys entered by you in settings only.*

## M. Optional enhancements (only after must-haves pass)

- `kit/` drop-in surplus-food widget + safety rule pack + NGO/rider peer templates (Potential Impact; from original PLAN.md).
- Vendored Leaflet map; self-hosted fonts; A2A Agent Card (`/.well-known/agent-card.json`, runtime does not read it); NANDA/agentic-websites registry listing (publishes site — Harshit's call).
- Publisher-funded router proxy so judges can chat without a key (needs server + spending caps; §A.7) — high value if time/budget allow, but adds abuse/cost risk.
- Real partner onboarding path: authenticated MCP/server-backed capacity + reservations, replacing demo `localStorage` state.
- Additional peer (NGO Gamma reserve) for multi-hop recovery; multi-operation command centre; impact reporting from real (future) data.

---

**Checkpoint statement:** This plan is based on plain-text inspection of the official specification, skill, references, templates, examples, and conformance docs, plus the existing RescueMesh prototype. No existing files were modified in producing it (other than creating this file), no official code was run or copied, and nothing herein claims implementation, integration, deployment, or conformance. Next step after Harshit's decisions (§L.3): Phase 2 foundation work.
