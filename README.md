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

## Try the public project

Start at [RescueMesh](https://rescuemesh-coordinator.vercel.app/). Choose **Kitchens & riders** to evaluate offers or transport without leaving the coordinator. Selecting a team opens its dashboard from its own origin. The dashboard shares only its layout height with the outer page. Simulated plans remain separate from partner records.

1. Open the [Command Centre](https://rescuemesh-coordinator.vercel.app/command.html) in a fresh tab. Choose **Plan 40 meals**. Simulate Hope withdrawing. Verify that coverage falls to 25, then recalculate and compare the two plans. Reject the new plan to leave dispatch untouched. This path uses simulated offers and requires no key.
2. Open **Ask the Rescue Agent** and ask for the current status. The local project guide reads the browser's state, including unmet meals, kitchen allocations and dispatch blockers. It cannot change the plan.
3. Open [Network Explorer](https://rescuemesh-coordinator.vercel.app/network.html). Expand **Try a partner question**. Select a kitchen or rider question and open the draft. Review or edit it before pressing Send. Loading the draft does not send a model request.
4. To actually request a partner answer, configure a supported model in the advanced browser agent settings. Before approving contact, check the partner's origin and the request. Choose **Decline** or press Escape to refuse. Choose **Allow** for a single request. **Always allow** can skip subsequent prompts for the same partner until reload. Never put credentials in the message field.

### Boundaries

The [official specification](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md) and its linked-site examples inform the browser consent flow. Public manifest discovery, a simulated rescue and a real model-mediated partner request are separate operations.

Choose **Enable local AI** for private generation with Qwen after a 429 MB model download. Otherwise, open-ended questions try a compatible installed browser model, then a separate Vercel function using the configured provider. See [assistant setup](docs/HOSTED_ASSISTANT.md). This path can receive submitted chat messages and aggregate plan counts. It requires working provider access and available credits. Never include sensitive details. The local guide and demo remain available if hosted requests fail.

Use the [deployment guide](DEPLOY_VERCEL.md) for the four production projects, provider configuration, analytics and verification. A scripted checker result does not verify real model acceptance.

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

