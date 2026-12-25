# RescueMesh — Open Agentic Web Challenge

Tagline: **Good food shouldn't wait.**
Deadline: 11 January 2027, 21:30 IST.

## Problem
Restaurants and caterers often have safe surplus food with only 1–3 hours of safe life left. Nearby NGO/community kitchens could serve it, and volunteer riders could move it, but phone calls and group chats are too slow. The food is wasted while people nearby are hungry.

## Product
Three independent open agentic websites that discover and call each other in the visitor's browser:

1. **RescueMesh (main)** — a restaurant posts surplus: dish, meals, veg/non-veg, allergens, cooked time, safe-until time, pickup area, packaging/temperature checklist. Live countdown, explainable match board, animated route, dispatch timeline.
2. **Seva Kitchen (NGO peer)** — publishes tonight's capacity, dietary acceptance, storage, closing time. Its agent answers capacity questions and accepts a reservation only after confirmation on its own site.
3. **SwiftSeva Riders (transport peer)** — publishes volunteer riders, vehicle capacity, insulated-box availability and ETAs. Its agent proposes a rider; assignment is confirmed before dispatch.

All partner names/data are clearly labelled demo data until real partners are onboarded.

## Safety gate (deterministic, not LLM-guessed)
- Expired / past safe-until time → dispatch refused.
- Unknown allergens, unsealed packaging, or unsafe holding temperature → dispatch refused with the exact reason.
- Match score is computed in plain JavaScript from capacity, dietary fit, distance, closing time and expiry margin, with the reasons shown. The LLM explains and orchestrates; it cannot invent capacity, riders or safety facts.

## Privacy
Exact pickup address and phone number are private context (`sly_data`): peer sites receive only area, meal count, dietary type, allergens and expiry. Exact details are revealed only after the human confirms dispatch.

## Agent networks
- Main: `rescue_coordinator` (front agent) + `safety_checker` + `match_planner`; tools = peer network URLs + website actions `get_rescue_state`, `create_surplus_listing`, `plan_rescue`, `confirm_dispatch` (irreversible, confirmation dialog).
- NGO peer: `seva_kitchen_assistant`; actions `get_capacity`, `reserve_capacity`.
- Transport peer: `rider_dispatcher`; actions `get_riders`, `assign_rider`.
- Each site: `agent-manifest.json`, `<name>.network.json`, vendored official `runtime/`, chat UI, BYOK LLM settings (Otari/OpenRouter), CORS `*` on public agent files, HTTPS hosting on three separate origins.

## 100-second demo flow
1. "40 veg meals, cooked 7pm, safe till 9:30pm" → listing created, countdown starts.
2. Agent checks safety, calls Seva Kitchen + SwiftSeva Riders (consent card shown).
3. Match board: capacity ✓, dietary ✓, rider ETA 18 min, route animates.
4. Confirmation dialog → dispatch → pickup code + timeline updates.
5. Quick cut: expired listing → agent refuses. Safety is a feature, not a footnote.

## Reusable community tool (Potential Impact bonus)
`kit/` — a drop-in surplus-food widget + safety rule pack any restaurant, caterer or housing society can add to its own site to become a RescueMesh node, plus a template for NGO/rider peer sites.

## Hosting plan
Three separate origins (e.g. three Cloudflare Pages or GitHub Pages sites) so cross-site calls are genuinely cross-origin. Needs Harshit's account for the chosen host; build and conformance-test locally first with the official `conformance/check_site.mjs`.

## Open items
- [ ] Read official agentify-website skill; vendor runtime unchanged.
- [ ] Build 3 sites; run build_network --check + conformance checker.
- [ ] Harshit: Devpost registration; Otari account/key for demo; hosting account.
- [ ] Screenshots, Devpost description, <2 min YouTube demo in Harshit's own voice.
