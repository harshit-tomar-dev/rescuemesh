# RescueMesh — Architecture

Four static site roots under `agentified/`, each its own Vercel project/origin:

| Site | Folder | Network | Role |
|---|---|---|---|
| RescueMesh | `agentified/rescuemesh` | `rescuemesh_coordinator` | Restaurant intake, command centre, allocation, recovery, dispatch |
| Seva Kitchen | `agentified/seva-kitchen-alpha` | `seva_kitchen_alpha` | NGO Alpha capacity/offers/reservations |
| Hope Tiffin Trust | `agentified/hope-tiffin-beta` | `hope_tiffin_beta` | NGO Beta dairy-free capacity/offers/reservations |
| SwiftSeva Riders | `agentified/swiftseva-riders` | `swiftseva_riders` | Volunteer transport offers/assignments |

Peer networks are fetched and **instantiated in the visitor's browser** under
the Open Agentic Web MVP protocol, on the visitor's router/key after consent.
This is not server-side remote execution. There is no RescueMesh server or
database; demo state is page memory + origin-scoped localStorage, labelled
per-browser demo state.

Deterministic logic lives in `shared/core.js` + `shared/demo-data.js`, copied
into each site's `js/` by `scripts/package_sites.mjs` so every origin is
self-contained. The official browser runtime is vendored unchanged in each
site's `runtime/` (hash-verified by the packaging script).

Main pages: `index.html` landing, `restaurant.html` portal, `command.html`
command centre + agent playground (assistant mount), `network.html` explorer.
Peers: portal + assistant on `index.html`. Assistant mounts on one page per
site, per the official skill.
