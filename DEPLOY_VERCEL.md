# RescueMesh — Vercel Deployment Runbook (for Harshit)

Simple steps. No code edits needed — only account clicks, env vars, and two commands after first deploy.
**Not deployed yet.** Live checks at the end must pass before submission (target submit 9 Jan 2027, deadline 11 Jan 2027 21:30 IST).

## 0. Before anything: key safety
- Revoke the Otari key that was pasted in chat. Create a NEW key with a small spend cap (~$5).
- The new key goes ONLY into Vercel Environment Variables. Never in chat, code, GitHub, or zip.

## 1. GitHub repo (Windows, in the unzipped `rescuemesh` folder)
Install Git + Node 22+ first. In VS Code terminal:
```powershell
git init
git add .
git commit -m "RescueMesh hackathon build"
```
Create an empty repo on github.com (name `rescuemesh`, no README), then:
```powershell
git remote add origin https://github.com/<your-username>/rescuemesh.git
git branch -M main
git push -u origin main
```
`.gitignore` already excludes env files, `.vercel`, logs, and `scripts/origins.production.json`.

## 2. Four Vercel projects (same GitHub repo, different Root Directory)
Vercel → Add New → Project → import `rescuemesh` four times:

| Project name | Root Directory | Framework Preset | Build Command | Output Directory |
|---|---|---|---|---|
| rescuemesh-coordinator | `agentified/rescuemesh` | Other | *(leave empty)* | *(leave empty)* |
| seva-kitchen-alpha | `agentified/seva-kitchen-alpha` | Other | *(leave empty)* | *(leave empty)* |
| hope-tiffin-beta | `agentified/hope-tiffin-beta` | Other | *(leave empty)* | *(leave empty)* |
| swiftseva-riders | `agentified/swiftseva-riders` | Other | *(leave empty)* | *(leave empty)* |

Each site's `vercel.json` already sets headers (CORS `*` + revalidate on manifest/network/links/agent-mcp/.well-known, security headers, bridge frameable cross-origin, visitor pages SAMEORIGIN, CSP report-only). Only the main project has `api/` functions (chat/tickets/export/health, region bom1 Mumbai).

Deploy all four. Note the four production URLs (e.g. `https://rescuemesh-coordinator.vercel.app`).

## 3. Env vars (main project only)
Vercel → rescuemesh-coordinator → Settings → Environment Variables (Production):

| Name | Value |
|---|---|
| `OTARI_API_KEY` | your NEW capped Otari key |
| `OTARI_MODEL` | `openai/gpt-oss-120b` |
| `ADMIN_EXPORT_TOKEN` | a strong password you invent (for Excel export) |
| `TICKET_WEBHOOK_URL` | Google Sheets script URL (step 4) |
| `ALLOWED_ORIGIN` | your main production URL, e.g. `https://rescuemesh-coordinator.vercel.app` |

Names are listed in `agentified/rescuemesh/.env.example`. After adding, redeploy main project.
Check: open `https://<main-url>/api/health` → JSON with `configured` booleans (no secrets shown).

## 4. Google Sheet for tickets (automated records)
Follow `docs/HOSTED_ASSISTANT.md` (copy-paste Apps Script): create Sheet → Extensions → Apps Script → paste code → Deploy as Web App (execute as you, access: anyone) → copy URL into `TICKET_WEBHOOK_URL` → redeploy main.
Without this, tickets are in-memory only (not durable) — the API says so honestly.

## 5. Stamp production origins (critical, after first deploy)
Peer links currently point at localhost. Fix with your real URLs:
1. Copy `scripts/origins.production.example.json` to `scripts/origins.production.json` and replace the four URLs with your real Vercel URLs (https, no trailing slash).
2. Clone the official repo beside this folder as `../agentic-web` (needed to rebuild generated network files), then run:
```powershell
node scripts/package_sites.mjs --origins scripts/origins.production.json
npm run check:partner
```
Expected: `check_all: all steps passed`. This stamps peer URLs/allowed origins into authored files and rebuilds generated files via the official builder — never hand-edit generated JSON.
3. Commit + push:
```powershell
git add .
git commit -m "Stamp production origins"
git push
```
Vercel redeploys all four projects automatically. (`origins.production.json` itself is gitignored; the stamped files are what deploy.)

## 6. Live verification checklist
- [ ] All 4 URLs load; main Home/Restaurant/Command/Network pages, mobile + desktop, no flicker/overflow
- [ ] Demo: Run Evening Harvest → 40/40 (Seva 25 + Hope 15, milk rejected) → approval dialog → dispatch
- [ ] Hope withdrawal → Recalculate → Rescue Recovery 40/40 → fresh approval
- [ ] Hosted AI: Ask the Rescue Agent → chat replies live (no visitor key); create test ticket → number shown → row appears in Google Sheet
- [ ] `GET /api/health` shows all configured booleans true
- [ ] Excel export: `curl -H "x-admin-token: <your token>" https://<main-url>/api/tickets/export -o tickets.xlsx`
- [ ] BYOK gear: ⚙ AI model settings → Connect with Otari / paste own key → live agent asks peers with consent cards → offers recorded → plan → approval
- [ ] Peer sites each open, capacity boards correct, demo labelling visible
- [ ] Official conformance per site (from `../agentic-web`):
```powershell
node ../agentic-web/conformance/check_site.mjs https://<each-site-url>/
```
- [ ] Partner check against production URLs per `docs/DEPLOYMENT.md`
- [ ] Screenshots + own-voice <2 min YouTube demo; Devpost submission with Otari email + genuine feedback

Do not claim conformance/live AI until these actually pass.

## 7. Rollback & key rotation
- Rollback: Vercel project → Deployments → previous deployment → Promote to Production. Or `git revert` + push.
- Key rotation (every 3–6 months or if leaked): create new capped Otari key → update `OTARI_API_KEY` in Vercel → redeploy main → delete old key in Otari. No code change.
- Watch Otari Activity + balance weekly; keep spend cap on.

## 8. Analytics & Speed Insights (see your visitors)
Scripts are already added to all 7 pages (`analytics.js` queues + `/_vercel/insights/script.js` + `/_vercel/speed-insights/script.js`, deferred, same-origin, no cookies/personal data). They only exist on Vercel — locally they 404 harmlessly and no data is collected from localhost/preview check copies.

**Enable in EACH of the 4 Vercel projects** (data is per project, so main + Seva + Hope + SwiftSeva separately):
1. Vercel dashboard → project → **Analytics** tab → **Enable** (Web Analytics)
2. Same project → **Speed Insights** tab → **Enable**
3. Redeploy (push any commit or Deployments → Redeploy), then visit the live site yourself once.

**Where to see it**
- **Analytics tab:** visitors, pageviews, top pages, referrers, countries, devices/browsers/OS. Data appears after deployment + real visits (usually within minutes; Speed Insights can take longer / needs more visits).
- **Speed Insights tab:** real-visitor performance score + Core Web Vitals (LCP/INP/CLS etc.), mobile vs desktop.
- Custom events wired (name only, no personal data/message/ticket content): `demo_run`, `recovery_triggered`, `recovery_recalculated`, `ai_settings_opened`, `hosted_chat_used`, `ticket_created`. Note honestly: Vercel custom events may require a Pro plan to view; pageviews/visitors work on the free Hobby tier within its monthly event limits, and detailed breakdowns/retention are limited on free tier — check current limits in the dashboard.
