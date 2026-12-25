# RescueMesh — Open Agentic Food-Rescue Network

**Good food deserves another destination.**

RescueMesh connects restaurants with surplus food, NGO kitchens with receiving
capacity, and volunteers with transport — as four independently deployable open
agentic websites for the Cognizant Open Agentic Web Challenge (deadline
11 January 2027, 21:30 IST). Independent sites publish agent networks; a
browser-based coordinator discovers them, requests offers after visitor
consent, allocates deterministically, and prepares dispatch for human approval.

All organisations, capacities, riders, routes and codes are **synthetic demo
data**, labelled everywhere. No real food is donated or delivered, no GPS is
tracked, and food safety is never certified by this software.

## Architecture

| Site | Folder | Network | Local origin |
|---|---|---|---|
| RescueMesh coordinator | `agentified/rescuemesh` | `rescuemesh_coordinator` | http://127.0.0.1:8080 |
| Seva Kitchen (NGO Alpha) | `agentified/seva-kitchen-alpha` | `seva_kitchen_alpha` | http://localhost:8081 |
| Hope Tiffin Trust (NGO Beta) | `agentified/hope-tiffin-beta` | `hope_tiffin_beta` | http://[::1]:8082 |
| SwiftSeva Riders | `agentified/swiftseva-riders` | `swiftseva_riders` | http://127.0.0.1:8083 |

Peer networks are fetched and run **in the visitor's browser** after consent,
on the visitor's own LLM key (BYOK) — not server-side remote execution.
Deterministic JavaScript (`shared/core.js`) decides safety and allocation;
agents orchestrate and explain. Signature demo: **Operation Evening Harvest**
(40 meals = Alpha 25 + Beta 15, Beta rejects the milk batch) with **Rescue
Recovery** replanning when Beta withdraws.

`sites/` is the preserved plain prototype, untouched. `shared/` is copied into
each site by packaging; official runtime vendored unchanged per site.

## Run and check locally

```shell
node scripts/package_sites.mjs     # copy shared/, verify runtime hashes
node scripts/check_all.mjs         # official build + --check x4, all tests
node scripts/check_all.mjs --partner  # + serve 4 origins, check_partner
```

Serve one site (example main):

```shell
node ../agentic-web/skills/agentify-website/scripts/serve_site.mjs agentified/rescuemesh --host 127.0.0.1 --port 8080
```

Open the command centre, run the labelled deterministic demo without a key, or
add your own Otari/OpenRouter key in **AI model settings** for live cross-site
agent calls. Never paste keys into chat or commit them.

## Deployment (Vercel)

One GitHub monorepo, four Vercel projects, Root Directory per site folder,
static output, per-site `vercel.json` headers (CORS only on public agent
files; global `nosniff`/Referrer-Policy/Permissions-Policy; CSP in
report-only mode until browser-verified on the deployed sites, because
BYOK fetches go to visitor-chosen providers and peer bridge iframes plus
the sandbox blob worker must keep working; `X-Frame-Options: SAMEORIGIN`
on visitor pages only — `bridge/` remains frameable cross-origin;
writes keep exact caller origins).
Production origin stamping + rebuild procedure: `docs/DEPLOYMENT.md`.

## Motion / design

"Fluid Rescue Network" redesign: liquid-glass pill nav with sliding
indicator, momentum scroll, scroll storytelling, state-driven command-centre
motion, distinct peer accents — native CSS/IntersectionObserver/rAF/SVG,
plus two locally vendored MIT libraries (no CDN): Lenis 1.3.32 on all four
sites and Three.js 0.188.0 lazy-loaded for the main hero only, skipped
(not even fetched) for reduced-motion, coarse pointers, save-data or
slow (`slow-2g`/`2g`/`3g`) connections, with meal-ledger/SVG fallback
also for no WebGL. The assistant runtime likewise lazy-boots when the
assistant section nears the viewport or an Ask link/prompt chip is
tapped (immediately on `#assistant` deep links).
Details, sizes and fallbacks: `docs/DESIGN_SYSTEM.md`.

## Docs

`docs/PRD.md`, `ARCHITECTURE.md`, `AGENT_NETWORK.md`, `NETWORK_PROTOCOL.md`,
`SAFETY.md`, `DESIGN_SYSTEM.md`, `TESTING.md`, `DEPLOYMENT.md`,
`DEMO_SCRIPT.md`, `HOSTED_ASSISTANT.md`.

## Limitations (honest)

- Static hosting, per-browser demo state; reservations/assignments are demo
  commitments in peer windows, not a shared real-world ledger.
- Partner replies are agent text recorded with provenance labels; authority
  comes from peer confirmation windows, not transcription.
- `write` actions run without prior display in the reference runtime;
  consequential actions are classified irreversible and dialog-gated.
- Packaging guard: once `scripts/origins.production.json` exists,
  `package_sites.mjs`/`check_all.mjs` reuse it automatically so stamped
  production origins are never silently reverted to localhost.
- Peer `motion.js` prompt-chip fallback navigates to
  `command.html#assistant`, which exists only on the main site; peer
  pages carry their own `#assistant` section so that fallback is
  unreachable there, but removing the section would 404 on a peer origin.
- Local BYOK hostname note: main (`127.0.0.1:8080`) and SwiftSeva
  (`127.0.0.1:8083`) share a hostname locally and cookies ignore ports,
  so the loopback BYOK cookie is not isolated between those two local
  sites (Alpha `localhost` and Beta `[::1]` are distinct); production
  sites are separate origins. The `shared/demo-data.js` comment claiming
  a different hostname per site is therefore only partly true locally.
- Conformance PASS is claimed only from actual official checker output on
  deployed HTTPS URLs; local file checks and partner checks are reported
  separately in `docs/TESTING.md` workflow.

## Colours, floating scroll, AI assistance & API keys

Palette: **Warm Sand & Cocoa** — light beige `#F7F1E8`, sand `#EFE3D3`,
cocoa `#5C4033`, terracotta accent. Lenis smooth scroll is tuned floaty
(lerp 0.085) with slow-floating hero elements and blur-rise reveals;
reduced-motion gets a fully static page.

**Do you need an API key?** No — the complete demo (matching, Rescue
Recovery, dispatch approval) works with no key as a labelled deterministic
simulation. For live AI chat, bring your own key: **Mozilla Otari**
(hackathon partner, recommended) or **OpenRouter**, pasted only into the
assistant's **⚙ AI model settings** in your browser. It is never sent to
RescueMesh (no server), never committed or published, and never shared
with peer sites; agents ask consent before contacting peers and a human
approves dispatch. Standout, within the rules: four independent agentic
sites, deterministic safety/allocation the model cannot override,
consent + peer-origin confirmation windows, Rescue Recovery failure
drill, inspectable manifest/network/links strip on the main index, command
centre and network-explorer pages and on each peer home page (the
restaurant portal has no strip; its footer links the artifacts). Not yet
deployed; no conformance PASS is claimed until the official checker
passes on the public URLs.
## AI chatbox

Tap **Ask the Rescue Agent** (or the peer equivalent) on any page: a slide-over
panel opens with quick prompts, labelled Guide help, and the live official-runtime
assistant. Live AI needs your own Mozilla Otari or OpenRouter key pasted only into
the labelled **⚙ AI model settings** button at the top of the panel — it opens the
official runtime settings (Connect with Otari, or paste your key; stays in your
browser; never paste it in
chat or code). Without a key, the labelled deterministic demo and Guide still work.


## Hosted RescueMesh AI + tickets

Visitors can chat with hosted RescueMesh AI (no key needed) and create support tickets (RM-YYYYMMDD-XXXX) from the chat panel on the main site. The owner's Otari key is read only from the server env `OTARI_API_KEY` on Vercel — never embedded. See [docs/HOSTED_ASSISTANT.md](docs/HOSTED_ASSISTANT.md) for revocation, env vars, Google Sheets automation and Excel export. Official BYOK agent mode is demoted to collapsed Advanced in the panel for conformance; hosted AI is the default, no visitor key or connect prompt.

## Deploy on Vercel
Main site live at https://rescuemesh-coordinator.vercel.app (hosted AI verified). See `DEPLOY_VERCEL.md` — peer projects, env vars, origins stamping, live checklist. Push to GitHub main to auto-deploy updates; env vars unchanged.

## Analytics
Vercel Web Analytics + Speed Insights scripts are on all pages (deferred, same-origin, no cookies). Enable **Analytics** and **Speed Insights** in each of the four Vercel project dashboards after deployment; visitors/pageviews/countries/devices/referrers and performance scores then appear in those tabs. See `DEPLOY_VERCEL.md` section 8.
