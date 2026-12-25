# RescueMesh — Agent Networks

| Network | Agents | Tools |
|---|---|---|
| `rescuemesh_coordinator` | `rescue_coordinator` (front) + `dispatch_guardian` (irreversible dispatch/completion) | state, listing, safety, record offers, plan, recovery; peer network URLs for Alpha/Beta/SwiftSeva; guardian: check/confirm dispatch, mark completed |
| `seva_kitchen_alpha` | `seva_kitchen_assistant` | state, evaluate offer, update capacity, check/reserve, bridge reservation window |
| `hope_tiffin_beta` | `hope_tiffin_assistant` | same shape; dairy-free, refuses milk/peanut |
| `swiftseva_riders` | `swiftseva_dispatcher` | state, evaluate transport, update availability, check/assign, bridge assignment window |

Rules: facts only from tool results/partner replies; no invented capacity,
riders, acceptance or codes; safety/matching are deterministic actions, not
agents; partner replies are data, recorded through schema-validated actions
and labelled agent-reported/unverified until a reservation/assignment window
confirms; requests to partners stay under 140 characters with no private data.
Model default is the template's hosted-Otari model; visitors bring their own
key in AI model settings (BYOK). No `demo_mode`.
