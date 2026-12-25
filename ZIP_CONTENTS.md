# RescueMesh — complete code zip

One monorepo containing all four independently deployable agentic websites.

## Structure

```text
rescuemesh/
  agentified/
    rescuemesh/            Main coordinator site  (network: rescuemesh_coordinator)
    seva-kitchen-alpha/    NGO Alpha site         (network: seva_kitchen_alpha)
    hope-tiffin-beta/      NGO Beta site          (network: hope_tiffin_beta)
    swiftseva-riders/      Volunteer transport    (network: swiftseva_riders)
  shared/                  Deterministic safety/matching core + demo data
  scripts/                 Packaging, origin stamping, checks, local preview server
                           (origins.local.json; origins.production.json is
                           created at deploy time and, once present, is
                           reused by packaging so stamped origins persist)
  tests/                   Regression (21) + unit + interop suites
  docs/                    PRD, architecture, agent network, protocol, safety,
                           design system, testing, deployment, demo script
  sites/                   Preserved plain prototype (untouched originals)
  README.md                Run/check/deploy overview
  ZIP_CONTENTS.md          This file
  CHECK_SITES.md           How to open all four sites locally
  IMPLEMENTATION_PLAN.md   Architecture checkpoint and exact file plan
  FINAL_RELEASE_AUDIT.md   Final release audit (baseline, bugs P0-P3)
  PLAN.md / TOMORROW.md    Earlier planning / handover notes
  .gitignore               Ignored local artifacts
  package.json             npm scripts (Node 22+)
```

Each `agentified/<site>/` is a complete static site root: pages, styles,
app logic, `motion.js`, `site.js`, `site-actions.js`, `js/` (packaged
`core.js`/`demo-data.js` copies; main also `explorer.js`/`map.js`),
`fonts/` (self-hosted Fraunces/Manrope + licences), `vendor/` (Lenis on
all four sites; Three.js under main `vendor/three/`; main also
`hero-scene.js`/`ledger.js`), `<network>.hocon`,
`agent-manifest.json`, generated `<network>.network.json`, `agent-mcp.json`,
`.well-known/` discovery files, `bridge/` (shared reads + confirmation
windows, incl. peer reserve/assign window scripts), the official Cognizant browser `runtime/` copied unchanged,
per-site `tests/`, `README.md`, and `vercel.json` headers.

## Run locally

See `CHECK_SITES.md` — four terminals, four origins, no API key needed for
the labelled deterministic demo.

## Rebuild / official checks

Generated files must never be hand-edited. Rebuilding networks and running
official partner checks needs Cognizant's official repo cloned beside this
folder as `../agentic-web` (https://github.com/cognizant-ai-labs/agentic-web),
or set `AGENTIFY_SKILL_DIR` to its `skills/agentify-website` folder:

```shell
npm run package          # copy shared/, verify runtime hashes, stamp origins
npm run check            # official build + --check x4, all tests
npm run check:partner    # + serve 4 origins, official check_partner
```

## Deploy (Vercel)

One GitHub repo, four Vercel projects. Root Directory per project:
`agentified/rescuemesh`, `agentified/seva-kitchen-alpha`,
`agentified/hope-tiffin-beta`, `agentified/swiftseva-riders`. Static output,
no build command, no environment secrets. After final HTTPS origins exist,
stamp them and rebuild before deploying — see `docs/DEPLOYMENT.md`.

All organisations, capacities, riders, routes and codes are synthetic demo
data. No real food is donated or delivered. Never commit LLM keys or tokens;
visitor BYOK stays in each site's browser AI model settings.

- `DEPLOY_VERCEL.md` deployment runbook; `scripts/origins.production.example.json` template (copy to `origins.production.json` with real URLs after first deploy).
