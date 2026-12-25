# RescueMesh — Design System

Palette — "Warm Sand & Cocoa" (light, soothing brown/beige, recoloured
2026-12-25 at Harshit's request; no green or plum identity): background
`#F7F1E8`, paper `#FFFDF8`, sand surface `#EFE3D3`, tan `#DCC7AC`, cocoa
primary `#5C4033`, deep cocoa `#3E2A20`, ink `#2E211A`, muted `#7A675A`,
terracotta/caramel accent `#C0764A` (dark ink `#96512E` for text), borders
cocoa-tinted. Heroes are light beige with cocoa text and soft tan/caramel
blobs; deep cocoa is reserved for footer, CTAs and accents. CSS variable
names (`--forest`, `--sage`, …) are kept for stability; values are the
sand/cocoa palette. Peer accents, muted: Seva honey amber `#C99A4A`, Hope
dusty rose `#C08A7E`, SwiftSeva slate blue-grey `#7A8B99`. Batch colours:
B1 honey, B2 cocoa, B3 dusty rose. Contrast: ink/background 13.9,
muted/background 4.8, accent-ink/background 5.3, white/cocoa 9.4 — AA.
Typography: self-hosted Fraunces 600 (display) + Manrope 400/700
(UI) in each site's `fonts/` with licence files — no external fonts, scripts
or images on the BYOK origin. Inline SVG icons (`currentColor`).

Vanilla HTML/CSS/ES modules, no build step, matching the official examples
and avoiding third-party scripts where visitors enter API keys. Assistant
theme variables (`--ns-*`) use the cocoa primary with white text.

## Fluid Rescue Network motion (2026-12-25)

Motion represents food moving through the network: partners connect,
allocations change, a failed connection is recovered. Implemented natively
(CSS transitions/transforms, IntersectionObserver, requestAnimationFrame,
SVG) — no React, Framer Motion or OriginKit components. Two libraries are
vendored locally with MIT licence files, never loaded from a CDN:

- **Lenis 1.3.32** (all four sites, `vendor/`, ~43.6 KB raw / ~10.9 KB gzip)
  — momentum smooth scroll on native scroll. Disabled for
  `prefers-reduced-motion`, coarse pointers and save-data; dialogs and
  internally scrolling regions use `data-lenis-prevent`.
- **Three.js 0.188.0** (main site only, `vendor/three/`,
  three.module.js 675,006 B + three.core.js 1,500,994 B raw;
  ~134.6 KB + ~298.2 KB gzip) — hero network scene (four participant
  nodes, meal particles on routes, mouse/scroll camera), lazy-loaded via
  dynamic import after first paint (requestIdleCallback), DPR capped at
  1.75, paused off-screen/hidden. Skipped entirely for reduced-motion,
  save-data, narrow screens or no WebGL; the meal-ledger + SVG pathways
  underneath are the complete static fallback.

Per site `motion.js` drives: liquid-glass floating pill nav (backdrop blur,
sliding active indicator, shrink on scroll, mobile slide-in menu with
Escape/close/focus handling), scroll progress, staggered reveals, parallax,
magnetic CTAs (fine pointers only), animated underlines. Homepage adds a
headline line-reveal, floating meal chips, organic SVG pathways with
travelling meal dots, a sticky list→offer→allocate→recover story and wave
section transitions. Peer sites share the tokens with distinct accents
(Seva amber warmth/steam, Hope calm dusty rose, SwiftSeva route blue/velocity).

Command centre motion is calmer and state-driven only: ledger cells,
counters and status animate on real (status, plan version, recovery event)
transitions from `App.page.getState()`. Beta withdrawal highlights the 15
affected meals and disconnects the old allocation; the revised Seva
allocation animates only from the real replanned state and still waits for
fresh human approval. Animation never dispatches or approves anything, and
dynamic content is never hidden pre-reveal.

Accessibility: skip links, labelled forms, visible focus, `aria-live`
status, full reduced-motion static path, responsive layouts,
consent/dialog focus handling from the official site.js template. Decorative
canvas/SVG is `aria-hidden` with text alternatives. Map is a custom SVG
route view; OSRM routing is fetch-only with loading/error/labelled-estimate
fallback. No GPS claims.

## Floating scroll + AI assistance (2026-12-25)

Lenis tuned floatier (lerp 0.085, wheelMultiplier 0.95, touchMultiplier
1.15; still off for reduced-motion/coarse/save-data). Hero chips, ledger
and boards float slowly (transform-only, paused off-screen); reveals use
blur+rise+scale; journey steps cross-fade. A floating "Ask the … Agent"
pill on every page glides to the official runtime assistant. Homepage and
command centre carry an "AI assistance" section explaining the API-key
story honestly: no-key deterministic demo (labelled), or visitor BYOK
(Mozilla Otari recommended, or OpenRouter) entered only in the assistant's
AI model settings in their browser — never sent to RescueMesh, never
published, never shared with peers. Example-prompt chips copy a prompt;
they never fake a reply. A "Built on the Open Agentic Web" strip links
the manifest, network definition and peer links for judges on the main
index/command/network pages and each peer home page — not on
`restaurant.html` (footer artifact links only there). Peer `motion.js`
prompt-chip fallback points at `command.html#assistant` (main-site-only
page); peer pages have their own `#assistant`, so it is unreachable
there. Assistant runtime lazy-boots on assistant-section visibility /
Ask tap / `#assistant` deep link. Local BYOK hostname caveat: main and
SwiftSeva share `127.0.0.1` locally (different ports; cookies ignore
ports), so loopback BYOK cookie isolation between those two is not
guaranteed locally, contrary to the `shared/demo-data.js` comment.
