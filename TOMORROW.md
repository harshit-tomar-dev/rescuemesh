# RescueMesh — tomorrow's one decision (26 Dec)

## Decision: use the official Cognizant runtime?
**Recommendation: yes.**

- The official repo (`cognizant-ai-labs/agentic-web`, already cloned locally) is **Apache License 2.0** — using/vendoring its runtime is permitted; keep the license/attribution notices.
- Judges run the official conformance checker, so the official runtime is the lowest-risk path to passing Stage 1 vs. writing our own from the spec.
- Our three plain sites already expose the exact `App.page` actions the runtime wraps, and passed 21/21 logic checks — agentification is wiring, not a rebuild.

## Once Harshit says yes, Cynthia does (no other input needed)
1. Vendor official `runtime/` unchanged into each of the 3 sites.
2. Write agent networks + `site-actions.js` (dispatch/reserve/assign marked irreversible → confirmation dialog).
3. Build published agent files, serve locally with CORS, run `build_network --check` + conformance checker.
4. Report verified results with screenshots-ready demo flow.

## Still needs Harshit later (not tomorrow's blocker)
- Devpost registration (also: hackathon registrants get free Otari credits, first 100 — worth claiming early).
- Hosting account choice for 3 separate HTTPS origins.
- Demo video in his own voice (<2 min), before 11 Jan 2027, 21:30 IST.
