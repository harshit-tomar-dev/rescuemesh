# RescueMesh — Deployment (Vercel)

One GitHub monorepo, four independently deployable Vercel projects. Each
project's **Root Directory** is one site folder; framework preset **Other**
(static), no build command, output is the folder itself:

| Vercel project | Root Directory |
|---|---|
| rescuemesh | `agentified/rescuemesh` |
| seva-kitchen-alpha | `agentified/seva-kitchen-alpha` |
| hope-tiffin-beta | `agentified/hope-tiffin-beta` |
| swiftseva-riders | `agentified/swiftseva-riders` |

Each site root contains `vercel.json` with headers: CORS
`Access-Control-Allow-Origin: *` + revalidate cache only on
`agent-manifest.json`, `<network>.network.json`, `links.json`,
`agent-mcp.json`, `.well-known/nsdeploy.json`,
`.well-known/nsdeploy-agent.json`; sandbox-worker CSP on
`runtime/sandbox-worker.js`. No framing denial on `bridge/` (caller sites
must load it). Write permissions are not weakened: bridge writes keep exact
caller origins in code, independent of headers.

## Production origin stamping (scripted, no hand-edits to generated files)
1. Create the four Vercel projects and note final origins.
2. Write `scripts/origins.production.json`:
   `{"rescuemesh":"https://…","seva-kitchen-alpha":"https://…","hope-tiffin-beta":"https://…","swiftseva-riders":"https://…"}`
3. `node scripts/package_sites.mjs --origins scripts/origins.production.json`
   (replaces local origins in authored files only).
4. `node scripts/check_all.mjs` — rebuilds every network so generated
   discovery/bridge files are regenerated; run tests.
5. Commit/push (Harshit's GitHub), deploy all four projects.
6. Verify from outside: `check_partner.mjs` on production peer URLs with
   `--origin <main origin>`, each peer as callee, then
   `node conformance/check_site.mjs https://<each-site>/`.
7. Keep sites live and free through judging.

No secrets or environment credentials are needed. Visitor LLM keys stay in
browser BYOK settings, never in repo/deployment config.
