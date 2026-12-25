# RescueMesh — Final Release Audit (Phase 1: Read-Only Baseline)

**Audit date:** 25 December 2026 · **Mode:** read-only audit, no code fixes, no deployment.
**Project:** RescueMesh — "Good food deserves another destination."
**Target:** Cognizant Open Agentic Web Challenge, deadline **11 January 2027, 21:30 IST**
(11 Jan 2027 08:00 Pacific / 16:00 UTC; Rules §1, main page).
**Verdict scale:** PASS (verified with evidence) · FAIL (verified failure) · PARTIAL ·
NOT TESTED · BLOCKED (needs external access/manual action). PARTIAL is never rounded up to PASS.

Official sources: rules https://cognizant-agenticweb.devpost.com/rules ·
main page https://cognizant-agenticweb.devpost.com/ ·
spec/repo https://github.com/cognizant-ai-labs/agentic-web
(local checkout commit `183e406`, 24 Dec 2026; MVP Profile 0.3 dated 18 Nov 2026 —
see ambiguity note in §2).

---

## 1. Executive summary

**Submission readiness today: FAIL / BLOCKED.** RescueMesh is **not deployed**:
no public URLs, no GitHub repo, no Vercel projects, Devpost registration unconfirmed,
production peer origins still localhost, and no description/screenshots/video exist yet.
None of these are code-quality failures; they are the remaining release path, and most
need Harshit's accounts/decisions (see §17).

**Local technical foundation: strong PARTIAL.** Verified this audit:

- Baseline `node scripts/check_all.mjs --partner` → **exit 0, all steps passed**:
  official build + `--check` ×4, **87/87 tests** (63 regression/unit/interop +
  agent tests 6/6 ×4), `check_partner` OK in every direction (local origins).
- Official runtime **byte-identical** to the official skill runtime on all four sites
  (39/39 files ×4, identical aggregate SHA-256).
- Official conformance checker, local `--local-site` mode, all four sites:
  **file checks 22 PASS + 1 WARN (S2 https, expected locally)**; **page/browser check
  NOT RUN** (no Chrome/Chromium discoverable in this VM); **model check skipped**
  (no `CONFORMANCE_OTARI_API_KEY`). Result line: *"FAIL. The files meet the Stage 1
  criteria, but the page check didn't run…"* — **conformance PASS is NOT claimed.**
- Secret scan: **zero hits**; conformance F1 (no API key in public files) PASS ×4.
- E2E cases A–O: **7 PASS, 6 PARTIAL, 2 NOT TESTED** (H peer connection failure,
  L human rejects recovery) at logic/test level; live cross-origin agent chat with a
  real model key remains **NOT TESTED**.
- One privacy-relevant bug found: **P1** — restaurant private-details form can submit
  exact address + phone into the URL on Enter (no submit handler).
- Design/a11y/perf static audit: no P0; several P2s (muted-text contrast 4.49:1,
  peer focus outline 2.14:1, Network Explorer agent extraction broken, check_all
  origin-desync trap after production stamping, missing global security headers).

**Bottom line:** the product logic, agent architecture and local conformance files are
in good shape. The critical path is: fix P1/P2s → GitHub + 4 Vercel projects →
stamp production origins → rebuild → official conformance on live HTTPS URLs →
live BYOK peer verification → screenshots + own-voice <2 min YouTube video →
Devpost submission (target 9 Jan buffer).

---

## 2. Official rules compliance matrix

Submission period 11 Nov 2026 20:00 PT – 11 Jan 2027 08:00 PT; judging
11–18 Jan 2027; winners on/around 19 Jan 2027 (Rules §1).
**Spec-version ambiguity (manual confirmation):** Rules §4 requires conformance with
the specification published at submission-period start (11 Nov 2026). Local spec is
MVP Profile 0.3 dated 18 Nov 2026; repo README FAQ says the challenge uses Profile
0.2 or 0.3, differing only in fixed links/typos. Likely equivalent, not proven from
the local checkout. Same question for the December conformance-checker version if a
borderline failure arises.

| # | Requirement | Mandatory? | Source | Verdict | Evidence / missing |
|---|---|---|---|---|---|
| 1 | Devpost registration ("Join Hackathon") | Mandatory | Rules §4 | **FAIL/BLOCKED** | Registration unconfirmed; Harshit must do it (also unlocks Otari credit info). |
| 2 | Submit within period | Mandatory | Rules §§1,4–5 | **PARTIAL** | Deadline verified 11 Jan 2027 21:30 IST; nothing submitted yet. |
| 3 | Eligibility: age of majority, no conflicts | Mandatory | Rules §3 | **NOT TESTED** | India not excluded (PASS on jurisdiction); age/employee/conflict status = Harshit attestation. |
| 4 | Working open agentic website, standard web tech | Mandatory | Rules §4 | **PARTIAL** | 4 static HTML/CSS/vanilla-JS sites + official runtime locally; not public yet. |
| 5 | Conform to spec at period start (Stage 1 gate) | Mandatory | Rules §§4,6 | **PARTIAL** | Local file checks PASS ×4; live/page/model checks not run; spec version ambiguity above. |
| 6 | Public website URL in submission | Mandatory | Rules §4 | **FAIL/BLOCKED** | Not deployed. Submit coordinator URL as primary; list 3 peer URLs in description. |
| 7 | Public conforming network JSON | Mandatory | Rules §4; spec §§2–3 | **PARTIAL** | `agent-manifest.json` + resolved `*.network.json` per site locally; public HTTPS/CORS untested. |
| 8 | Browser runtime executing the network | Mandatory | Rules §4; spec §3 | **PARTIAL** | Official runtime in each `runtime/`, byte-identical; unverified on public origins. |
| 9 | User/agent interaction interface | Mandatory | Rules §4 | **PARTIAL** | Assistant mount + actions present; deployed click-through + checker page check outstanding. |
| 10 | LLM/key configuration interface | Optional in rules; practically essential for BYOK design | Rules §4; spec §4 | **PARTIAL** | Manifests default Otari BYOK router; runtime supports Otari/OpenRouter; live flow untested. |
| 11 | Network interacts with own website (grounded actions) | Required in substance (spec §6, checker) | Rules §4; spec §6 | **PARTIAL** | Main 10 `website_*` tools; peers 6 each; live grounded execution untested. |
| 12 | Interact with other agentic websites | Optional in rules; core to RescueMesh/Stage 2 | Rules §4 | **PARTIAL/BLOCKED** | Architecture + local partner checks OK; `allowed_peers` still localhost; production stamping + consent + live calls pending. |
| 13 | Callable by external agentic websites | Optional alternative | Rules §4; spec §3 | **PARTIAL** | Bridges + public files present; external-origin call untested. |
| 14 | HTTPS + CORS on public agent files | Mandatory for Stage 1 | Spec §3; checker | **BLOCKED** | `vercel.json` headers configured; no deployment to verify. |
| 15 | Current-browser compatibility | Mandatory | Rules §4 | **NOT TESTED** | No browser in VM. Minimum: current Chrome (checker uses Chrome 120+) + one non-Chromium + mobile. |
| 16 | Free access for judging until judging ends | Mandatory | Rules §4 | **PARTIAL** | Sites free; live AI needs visitor BYOK key (spec/checker permit BYOK). Risk: rules say "without any restriction" — description/site must explain free no-key demo + free-key path. Never embed a shared key. |
| 17 | New or significantly updated in period | Mandatory | Rules §4 | **PASS** | Created Dec 2026, inside period. Keep dated history (GitHub) as evidence. |
| 18 | Original work / no IP infringement | Mandatory | Rules §§4,7 | **PARTIAL** | Synthetic data, fictional orgs; final attestation + asset audit by Harshit. No implied real NGO endorsement. |
| 19 | Open-source expectation | **Ambiguous** | Main page vs Rules §7 | **Manual confirmation** | Main page frames builds as open source; rules preserve entrant IP, no repo expressly required. Safest: public GitHub repo + clear licence. Rules prevail (§11.4). |
| 20 | Third-party licence compliance | Mandatory | Rules §4 | **PASS locally** | Runtime Apache-2.0 (`runtime/LICENSE.txt` ×4); Lenis MIT; Three.js MIT (main); Manrope/Fraunces OFL-1.1 — licence files present in every deploy root; keep them deployed. |
| 21 | Text description of features/functionality | Mandatory | Rules §4 | **FAIL** | Not written/submitted. Outline in §11/§17. |
| 22 | Demo video <2 min, browser footage, entrant speaking, no AI voice | "Should" in rules; "must" on main page — treat as mandatory | Rules §4; main page | **FAIL** | Not recorded. Harshit's own voice; show deployed site + genuine peer interaction. |
| 23 | Public YouTube link on Devpost | Mandatory | Rules §4 | **FAIL** | No video. Unlisted ≠ publicly visible. |
| 24 | No unauthorised trademarks/copyrighted music in video | Mandatory | Rules §4 | **NOT TESTED** | Avoid music/logos/stock unless rights documented. |
| 25 | ≥1 screenshot | Mandatory | Rules §4 | **FAIL** | None captured from deployed sites yet. Checklist §11. |
| 26 | English materials or translation | Mandatory | Rules §4 | **PARTIAL** | Site/manifest copy English; description/video/captions must be too. |
| 27 | Otari account + feedback | Optional in rules | Rules §4 | **NOT TESTED** | Account status unknown; credits reportedly first-100 registrants. |
| 28 | If Otari used: account email + 1–2 sentence problem/improvement | Conditional (main page) | Main page | **FAIL** | RescueMesh defaults to Otari → complete both if form asks. Do not invent email/feedback; base on real testing. |
| 29 | Community tools/services link | Optional, may help Impact | Rules §4 | **PARTIAL** | Only claim if publicly accessible. |
| 30 | Stage 1 conformance pass | Mandatory gate | Rules §6 | **BLOCKED** | Needs deployed HTTPS + checker page/model run. Files-only ≠ judging pass. |

**Judging:** Stage 1 pass/fail conformance; Stage 2 equally weighted Technological
Implementation, Design, Potential Impact, Quality of Idea (tie-break in that order).

**Ambiguities for manual confirmation:** spec freeze 0.2 vs 0.3; checker version;
video "should" vs "must" (treat as must); Otari fields; open-source expectation;
free-access vs BYOK; one primary URL vs four sites; eligibility facts; Devpost/Otari
registration status.

---

## 3. Open Agentic Web conformance matrix

Local evidence only; live column is uniformly BLOCKED until deployment.

| Check | Local verdict | Live verdict | Evidence |
|---|---|---|---|
| Discovery files (`.well-known/nsdeploy*.json`, `agent-mcp.json`) | PASS | BLOCKED | Present ×4, valid JSON, correct network/front-man; `available:false` honest static reason. |
| Manifest (`agent-manifest.json`) | PASS | BLOCKED | Correct network file refs, actions module/bridge, theme `#5C4033`, Otari BYOK router, `mock:false`. |
| Resolved network JSON | PASS | BLOCKED | Keys metadata/llm_config/max_steps/tools (+link_labels main); model `alibaba/qwen3.8-flash`; front-agent tools match manifest; main lists 3 peer network URLs as tools. |
| Runtime present + unchanged | PASS | BLOCKED | 39/39 files byte-identical ×4 vs official skill runtime; aggregate SHA-256 `80b6845b…88d`. |
| Website actions + classifications | PASS (static) | NOT TESTED | Main: 3 read/5 write/2 irreversible; peers: 3 read/1 write(page-local)/2 irreversible. Closed schemas, bounded quantities. |
| Bridge reads | PASS (static) | NOT TESTED | Peer public reads `callerOrigins:['*']` (public-page facts only); main read exact peer origins, summary only. |
| Bridge writes | PASS (static) | NOT TESTED | Reserve/assign windows: irreversible, exact main origin only, `confirmsInWindow:true`, visitor name not stored/returned, cancel = refusal. |
| Consent before partner contact | PASS (static) | NOT TESTED | `site.js` wraps `engine.onConsent` + `onActionConfirm`; Escape ≠ confirm; mixed batches refused. Runtime behaviour needs browser. |
| Peer config / allowed_peers | PASS (local) | FAIL (prod) | Exact localhost origins 8080–8083 everywhere peer URLs occur; must be stamped to production HTTPS and rebuilt. |
| CORS / cache headers | PARTIAL | NOT TESTED | `vercel.json`: CORS `*` + revalidate on 6 public files/site + sandbox-worker CSP. No global CSP/security headers; all pages frameable (only bridge needs it). |
| HTTPS | FAIL (local http, expected) | BLOCKED | Checker S2 WARN locally; production must be HTTPS. |
| Official checker file checks | PASS ×4 | — | 22 PASS + 1 WARN per site, `--local-site`, exit 1 due to page check not running. |
| Official checker page/browser check | BLOCKED | BLOCKED | "Chrome or Chromium was not found" in this VM. |
| Official checker model check | NOT TESTED | NOT TESTED | `CONFORMANCE_OTARI_API_KEY` not set; skipped. |
| `check_partner` discovery | PASS (local) | NOT TESTED | Main→Alpha/Beta/Riders + all callee checks exit 0 on local origins. |
| Live cross-origin agent calls | NOT TESTED | NOT TESTED | No key, no deployment, no browser. Config presence ≠ working connection. |
| External site calling RescueMesh | NOT TESTED | NOT TESTED | Bridge structure present; never exercised from a foreign origin. |

**Known limitation (documented):** reference runtime runs `write` actions without
prior display; all consequential actions are irreversible + dialog-gated.

---

## 4. Four-site deployment status

| Site | Deploy root | Network | Files/size | Status |
|---|---|---|---|---|
| RescueMesh Coordinator | `agentified/rescuemesh/` | `rescuemesh_coordinator` | 84 files / 4.7 MB | **Not deployed** |
| Seva Kitchen Alpha | `agentified/seva-kitchen-alpha/` | `seva_kitchen_alpha` | 75 / 2.4 MB | **Not deployed** |
| Hope Tiffin Beta | `agentified/hope-tiffin-beta/` | `hope_tiffin_beta` | 75 / 2.4 MB | **Not deployed** |
| SwiftSeva Riders | `agentified/swiftseva-riders/` | `swiftseva_riders` | 75 / 2.4 MB | **Not deployed** |

Evidence: no `.git`, no `.vercel/`, no `scripts/origins.production.json`, no
production URLs anywhere (only example in a script comment). Local origins:
main `http://127.0.0.1:8080`, alpha `http://localhost:8081`, beta
`http://[::1]:8082`, riders `http://127.0.0.1:8083`. Repo total 345 files / 13 MB;
`sites/` preserved prototype 9 files/128 KB; `shared/` 2 files (copies in each site
hash-identical); `scripts/` 4; `tests/` 4; `docs/` 9. Deployment plan: one GitHub
monorepo, four Vercel projects, Root Directory per `agentified/<site>`, static, no
build; then stamp origins (`package_sites.mjs --origins scripts/origins.production.json`),
rebuild generated files, redeploy. **Trap found:** `check_all` always runs packaging
without `--origins`, so re-running checks after stamping silently reverts
`js/demo-data.js` copies to localhost while other files stay production (P2, §14).

---

## 5. Peer interoperability test results

| Relationship | Discovery/config | Live agent call | Consent flow | Verdict |
|---|---|---|---|---|
| Main → Seva Alpha | PASS local (`check_partner` OK) | NOT TESTED | NOT TESTED (static PASS) | **PARTIAL** |
| Main → Hope Beta | PASS local | NOT TESTED | NOT TESTED (static PASS) | **PARTIAL** |
| Main → SwiftSeva | PASS local | NOT TESTED | NOT TESTED (static PASS) | **PARTIAL** |
| Peers as callers | Peers have `allowed_peers:[]`, closed policy — by design they answer via bridge, don't call out | NOT TESTED | — | **PARTIAL** (architecture-consistent) |
| External origin → any site | Bridge present | NOT TESTED | NOT TESTED | **NOT TESTED** |
| Shared reads | Static PASS (public facts; main summary-only exact-origin) | NOT TESTED | — | **PARTIAL** |
| Shared writes (reserve/assign windows) | Static PASS (exact origin, confirmsInWindow) | NOT TESTED | NOT TESTED | **PARTIAL** |
| Error propagation / invalid peer reply | PARTIAL (transcription validation strong; malformed free-text untested; NGO `sourceNetworkUrl` not origin-pinned unlike rider) | NOT TESTED | — | **PARTIAL** |
| Connection failure / timeout | NOT TESTED (no failure-mode test anywhere) | NOT TESTED | — | **NOT TESTED** |
| Human confirmation | PARTIAL (classification/dialog words tested; browser gate untested) | NOT TESTED | — | **PARTIAL** |

Honest summary: peer *configuration and discovery* are verified locally; genuine
cross-origin agent collaboration with a live model has **never been exercised**.
That is the single biggest technical unknown before judging.

---

## 6. End-to-end workflow results (cases A–O)

Logic/test-level evidence; simulated/recorded offers, not live peer agents.
**Tally: 7 PASS · 6 PARTIAL · 2 NOT TESTED.**

| Case | Verdict | Evidence |
|---|---|---|
| A Normal allocation 40=25+15 | PASS | `tests/unit/core.test.mjs:418`, `tests/interop/local-flow.test.mjs:12`, rider-flow dispatch with all refs. |
| B Insufficient NGO capacity | PARTIAL | Core partial-split/rejections PASS; but `createRescuePlan` refuses any `ok:false` allocation (`agentified/rescuemesh/app.js:460`), making partial-plan + unmet-acknowledgement flow unreachable/untested. Decide intent. |
| C Dietary incompatibility | PASS | Category/dietary/unknown-allergen rejected whole; Beta milk rejection; recorded milk offer refused. |
| D Missing allergen info | PASS | Unknown/missing declaration refuse; empty list = declared none. |
| E Unknown/insufficient food safety | PASS | Deadline/prep/packaging/temp/storage suite; unsafe batch gets no allocation. |
| F Transport unavailable | PARTIAL | Core no-rider honest refusal + Sana backup PASS; app `volunteer-unavailable` recovery path untested. |
| G Invalid peer response | PARTIAL | Over-quantity/fractional/expired/unknown/window-overflow + 9 invalid rider replies refused. Malformed free-text/non-object untested; NGO source URL not origin-pinned. |
| H Peer connection failure | **NOT TESTED** | No network/timeout/unreachable test; interop suite explicitly excludes network. |
| I Partner withdrawal | PASS | Withdrawn rejects all; broken plan unmet B2+B3; app recovery invalidation. Simulated, not live peer withdrawal. |
| J Alternative found | PASS | Alpha window 2 re-ask; Sana backup; recovery replans to Alpha 40. |
| K No alternative found | PARTIAL | Core honest unmet PASS; no app/UI end-state E2E (see B). |
| L Human rejects recovery | **NOT TESTED** | No decline-recovery action/test; only dialog decline words asserted. |
| M Human approves recovery | PARTIAL | Logic recovery→recalc→dispatch→completion PASS, not-dispatched-before-approval asserted; browser dialog gate untested (`demoOverride:true` function call). |
| N Duplicate reservation | PARTIAL | Double-allocation prevented; duplicate dispatch idempotent; prototype reserve/assign refused. Agentified peer-store duplicate reserve/assign + duplicate `offerId` untested. |
| O Expired/invalid offer | PASS | Expired ignored (40 unmet), invalidated, recorded-expired and rider-expiry refusals. App stale-offer check untested. |

Workflow narrative (listing → peer evaluation → Beta milk rejection → allocation →
withdrawal → Rescue Recovery → fresh approval → dispatch) is verified at logic
level; the same flow through live agents in a browser is **NOT TESTED**.
System never claims delivery from assignment: completion is "demo acknowledgement
only; no real delivery is claimed" (`app.js:714`); dispatch labelled "Dispatched (demo)".

---

## 7. Food-safety verification

| Item | Verdict | Evidence |
|---|---|---|
| Collection vs safe-use deadlines separate | PASS | Separate fields/checks incl. prep consistency (`shared/core.js:141-201`); each past-deadline tested with other future. "Safety is never inferred from a countdown alone." |
| Preparation time recorded/required | PASS | Missing/future `preparedAt` refuses. |
| Storage conditions represented | PARTIAL | Hot ≥60°C / chilled ≤5°C enforced per record; room/unknown holding refuse; missing records refuse. Gaps: shelf-stable needs no temp record; record recency/history unchecked; `safetyVerification.basis` not required. |
| Temperature not fabricated; null blocks | PARTIAL | `celsius:null` → NaN → refusal in code (`core.js:253-256`) but no explicit test. |
| Allergen/ingredient data required | PASS | Unknown/missing declarations block matching (cases C/D). |
| Rejection reasons explained | PASS | Exact per-batch/window/volunteer reason strings surfaced in offers/plans. |
| Human approval before dispatch | PARTIAL | Irreversible classification + dialogs static PASS; browser gate NOT TESTED. |
| Synthetic data labelled | PASS | Demo labelling pervasive (8–35 mentions/page); manifests `mock:false` with demo data labelled in UI/copy. |

---

## 8. Security and privacy audit

| Item | Verdict | Evidence |
|---|---|---|
| Secrets in repo/public files | PASS | Scan of 173 files (excl. runtime/vendor): zero key/token patterns; no `.env*`/keys; conformance F1 PASS ×4. One false positive: localStorage key *name*. |
| API-key handling | PASS (static) | Authored code has no key handling; BYOK only via official runtime settings. Local caveat: main+riders share `127.0.0.1` (ports differ, cookies don't) so loopback key mirror applies locally — comment in `shared/demo-data.js` claiming distinct hostnames is false locally (P3); production distinct HTTPS origins unaffected. |
| Pickup code privacy | PASS (static) | `crypto.getRandomValues`, memory-only, returned solely as `sly_data:{pickup_code}`; hocon `allow.to_upstream` to `rescue_coordinator` only; absent from state/audit/public JSON; tests assert absence. Shown on main page post-dispatch by design. |
| Exact address/phone | **PARTIAL — P1 bug** | Stored separately (`rescuemesh-main-private-v1`), stripped from state/audit/bridge, never in peer payloads (PASS) — **but** `restaurant.html:132` private form has no submit handler; Enter submits GET with `?exactAddress=…&phone=…` in URL/history, contradicting the on-page promise. One-line fix, next phase. |
| Public JSON private data | PASS | Grep: only instructional text + sly_data declaration; no values. |
| Bridge write permissions | PASS (static) | Exact main origin, never `*`; confirmsInWindow; visitor name not stored/returned. |
| XSS | PARTIAL | 50 `innerHTML` sinks; interpolated values consistently `esc()`-escaped incl. peer-manifest strings; unescaped are numeric/validated. localStorage state not re-validated on load → self-XSS only (low). No eval/document.write. |
| External resources | PASS | No CDN scripts/fonts/images; only external fetch OSRM (demo coords, labelled fallback) + runtime BYOK/peer fetches. |
| Logging | PASS | No logging of keys/codes/address/phone found. |
| CORS/CSP/headers | PARTIAL | Public-file CORS/cache + sandbox CSP correct; no global CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`; all pages frameable. Deployed behaviour NOT TESTED. |
| Local dev server | PARTIAL | `serve_local.mjs` prefix path check theoretically escapable (sibling prefix), woff2 MIME missing — local preview only. |
| Dependency vulns | PASS (n/a) | Zero npm dependencies; vendored Lenis/Three pinned with licences. |

---

## 9. Functionality audit (static; no click-through possible)

Inventory: 55 buttons, ~144 links, 43 inputs, 8 selects, 13 forms, 4 static dialogs
(+ dynamic assistant dialog/site), 0 images. **Handler coverage PASS (static)** —
every control ID referenced in JS except `private-form` (P1 above). Prompt chips
honestly copy + scroll to assistant (no faked replies). Disabled-until-valid
controls gated by JS. No TODO/lorem/placeholder handlers.
**PARTIAL items:** 6 `href="#"` (command peer links rewritten by JS; dead without JS;
peer main-links hardcode `127.0.0.1:8080` pre-JS — P2 for production no-JS);
all forms `novalidate` with domain-JS validation into `aria-live` regions (good),
but no `aria-invalid`/`aria-describedby`/focus-to-error (P2).
**Empty/loading/error states PASS:** loading placeholders, "no batches/offers/plan
yet", explorer per-peer unreachable + retry, map estimate fallback, assistant
failure text. No `aria-busy` (P3).
Per-area (restaurant listing/validation/deadlines; NGO capacity/dietary/reserve/
withdraw; transport availability/assign; coordinator discovery/validation/
allocation/recovery/approval/audit; agent chat/BYOK) logic is test-covered per §6;
**actual browser behaviour of every control: NOT TESTED** in this VM (preview
click-throughs in earlier sessions verified deterministic controls only, not live
agent/consent flows).

---

## 10. Responsive design audit (static only)

Breakpoints cover 390/768/1024/1440 (main max-width 520–1024 + 1180 wrap; peers
560–1600 + 1120 wrap; mobile menu ≤860/880px with no-JS wrapped fallback).
`overflow-x:clip`, `min-width:0` grid children, scrollable table wrappers.
**Verdict PARTIAL:** rendering at the four widths NOT TESTED (no browser);
clip can mask real overflow. Touch targets: buttons ≥44px PASS; inputs ~38–42px,
checkboxes, footer links, mobile AI pill ~40px below 44 (P3).
Contrast (computed): body 13.04:1 PASS; cocoa/ivory 7.86, white/cocoa 9.39 PASS;
accent-ink 5.00 PASS; **muted `#7A675A` 4.49:1 on ivory / 4.24 on sand — FAIL AA**
for small text (P2); **peer focus outline 2.14:1 — FAIL** 3:1 non-text (P2);
SwiftSeva accent-ink 4.15:1 fail if normal text; glass-nav contrast over scrolling
content NOT TESTED. Warm Sand & Cocoa tokens consistent; distinct peer accents
(Seva honey `#C99A4A`, Hope dusty rose `#C08A7E`, SwiftSeva slate `#7A8B99`) with
distinct motion. Motion: Lenis lerp 0.085 floatier tuning, blur-rise reveals,
float animations paused off-screen, Three.js lazy + fallback — static PASS;
feel/frame-rate NOT TESTED.

---

## 11. Accessibility audit (static)

**PARTIAL PASS.** PASS: landmarks, single h1/page, no heading skips, all inputs
labelled (incl. JS-generated), `aria-labelledby` sections, live regions/announcer,
skip links ×7, decorative SVG/canvas `aria-hidden`, native `showModal` dialogs with
focus on safe/cancel button (never irreversible confirm), Escape closes menu +
restores focus, focus-visible outlines, reveal force-reveals on `focusin`,
reduced-motion CSS+JS gates (peers live-listen; main snapshots at load, P3).
Gaps: peer focus-outline contrast fail (P2); skip-link focus not moved on main
non-index pages / peers without Lenis (P2); validation errors not field-associated
(P2); assistant dialog close can drop focus to body (P2/P3); main outside-click menu
close steals focus, peer resize force-focus (P3); dialog `open`-attribute fallback
lacks trap/Escape (P3). Screen-reader behaviour: **NOT TESTED**.

---

## 12. Performance measurements (sizes measured; runtime NOT TESTED)

| Site | HTML | CSS (gz) | App JS | Fonts | Lenis (gz) | Three (gz) |
|---|---|---|---|---|---|---|
| Main | 52,080 (4 pp) | 47,452 (11,917) | 204,774 | 46,468 | 43,635 (10,883) | 2,176,000 (430,632) |
| Seva | 15,932 | 31,147 (8,229) | 126,429 | 46,468 | 43,885 (11,056) | — |
| Hope | 15,898 | 31,297 (8,230) | 126,487 | 46,468 | 43,885 (11,056) | — |
| SwiftSeva | 12,784 | 31,436 (8,317) | 109,797 | 46,468 | 43,885 (11,056) | — |

Three.js lazy-load PASS (idle + ≥640px + motion-OK + no save-data; DPR cap 1.75;
pause off-screen/hidden; fallback complete) but 431 KB gzip with no
coarse-pointer/connection-speed gate (P2) and no context-loss handler (P3).
Assistant runtime (~398 KB raw / ~130 KB gzip top-level) boots eagerly on
command/peer pages (P2 — defer to visibility/tap). One render-blocking stylesheet;
module scripts deferred; self-hosted fonts `font-display:swap`, no preload, no
images/CDN/analytics. No static-asset cache headers (P3). Backdrop-blur + reveal
blur mobile GPU cost NOT TESTED. **Lighthouse/CWV: NOT TESTED** (not installed).

---

## 13. Test results (baseline, this audit)

- Node `v24.22.1`.
- `AGENTIFY_SKILL_DIR=~/workspace/hackathon/agentic-web/skills/agentify-website node scripts/check_all.mjs --partner`
  → **exit 0**, `check_all: all steps passed`. Packaging OK (shared copied ×4,
  runtime byte-identical 39 files ×4); official build + `--check` exit 0 ×4;
  **63/63** regression+unit+interop; agent tests **6/6 ×4**; `check_partner` OK
  main→each peer + all callee checks. Total **87/87**.
- File integrity: SHA-256 of 345 files before/after baseline — **no content
  changes** (32 generated/copied files timestamp-only).
- Official conformance `--local-site` ×4 (official `serve_site.mjs`):
  file checks **22 PASS + 1 WARN (S2 https)** each; page check **not run**
  (no Chrome found); model skipped (no key); exit 1 each. **Not a PASS.**
- Test inventory: unit 35 (`tests/unit/core.test.mjs`), regression 21 (recreated
  prototype baseline, honestly labelled), interop 4+3, agent template 6×4
  (read action executed; write/irreversible classified, not executed).
- Secret scan PASS (§8). No test was skipped silently; browser/model/live tests
  do not exist in suite — recorded as NOT TESTED, not passed.

---

## 14. Bugs discovered

**P0 — submission blockers**
1. Not deployed: no public HTTPS URLs, peer origins localhost, Stage 1 cannot pass. (Expected at this stage; needs Harshit's GitHub/Vercel.)
2. Devpost registration unconfirmed; no description/screenshots/video. (Harshit actions.)
3. Live conformance page+model check and live cross-origin agent collaboration never verified — unknown until deployed with Chrome + key.

**P1 — critical product/privacy**
4. Private-details form Enter → GET leak of exact address + phone into URL/history (`restaurant.html:132`, no submit handler).
5. Partial/no-alternative plan flow unreachable: `createRescuePlan` refuses all `ok:false` allocations (`app.js:460`); unmet-acknowledgement path dead/untested (cases B/K).
6. No tests for peer connection failure (H) or human rejects recovery (L); browser human-approval gate (M) unverified.

**P2 — quality**
7. Network Explorer reads `networkFile.agents`; generated JSON has `tools` → agents/peers always "not listed" (judge-facing).
8. `check_all` packaging without `--origins` desyncs stamped production origins back to localhost in `demo-data.js` copies.
9. Muted text contrast 4.49/4.24:1 (AA fail); peer focus outline 2.14:1 (fail); SwiftSeva accent-ink 4.15:1.
10. Skip-link focus not moved (main non-index; peers w/o Lenis); validation errors not field-associated; assistant dialog focus drop on close.
11. `href="#"` peer links + hardcoded localhost main links dead/wrong without JS.
12. No global CSP/security headers in `vercel.json`; all pages frameable.
13. Assistant runtime eager boot (~130 KB gzip); Three.js 431 KB gzip w/o coarse/connection gate.
14. NGO recorded-offer `sourceNetworkUrl` not origin-pinned (rider is); malformed peer reply untested; agentified duplicate reserve/assign untested; `volunteer-unavailable` recovery untested; `celsius:null` untested.
15. Docs mismatches: README "inspectable strip every page" (absent `restaurant.html`); ZIP_CONTENTS omissions; peer motion `command.html` fallback; BYOK hostname comment false locally.

**P3 — polish**
16. Sub-44px inputs/checkboxes/footer links/mobile AI pill; menu focus steals; main reduced-motion snapshot; no `aria-busy`; no asset cache headers; no WebGL context-loss handling; dialog fallback trap; `serve_local` path-prefix + woff2 MIME; `tests/` publicly served from deploy roots; localStorage state not re-validated (self-XSS only); temp-record recency/`basis` unchecked.

## 15. Bugs fixed

**None in Phase 1** — read-only audit per Harshit's instruction. Baseline run
changed no file content (SHA-256 verified). Fixes await his review (§18 plan).

## 16. Remaining blockers

- Deployment (GitHub repo + 4 Vercel projects + production origins + stamping/rebuild).
- Official conformance PASS on live HTTPS URLs (page + model checks with Chrome).
- Live BYOK cross-origin verification (consent, peer calls, windows, recovery) with Harshit's own Otari/OpenRouter key entered in site settings.
- Devpost registration + submission package (description, screenshots, public YouTube <2 min own-voice video, Otari email/feedback if form asks).
- P1 fixes (private-form leak, partial-plan decision, H/L tests).
- Manual confirmations: eligibility, spec/checker version, open-source expectation, free-access/BYOK wording.

## 17. Manual tasks requiring Harshit's action

1. Register on Devpost (Join Hackathon); confirm eligibility facts.
2. Create GitHub repo (public recommended) and push monorepo; create 4 Vercel projects with Root Directory per `agentified/<site>`; give Cynthia the 4 production URLs.
3. Create Mozilla Otari account (credit eligibility), keep account email + genuine feedback note ready; type key only into deployed site settings, never chat/code.
4. Approve remediation phase (P1/P2 fixes) and deployment (approval gates: architecture/runtime/permissions/consent/deployment changes).
5. Record <2 min public YouTube demo in own voice, browser footage, no AI narration/music; approve screenshots + description.
6. Submit on Devpost before 11 Jan 2027 21:30 IST (target 9 Jan); keep sites live through judging (to 18 Jan).

**Submission prep outline (draft in remediation phase):**
- Title: RescueMesh — tagline "Good food deserves another destination."
- Description structure: problem → why open agentic web (independent orgs, no central platform) → four sites + primary/peer URLs → how agents discover/consent/evaluate → deterministic safety/allocation → Rescue Recovery → human approval → BYOK/Otari setup → synthetic-demo limits → testing instructions → impact.
- Screenshot checklist: main hero; command centre Plan v1 40/40; Beta milk rejection; withdrawal → Plan v2 diff; consent card; approval dialog; peer site; network explorer; mobile view.
- Video script outline (<2:00, own voice): 0:00 problem/hook · 0:15 four independent sites · 0:35 run Evening Harvest, Beta rejects milk · 0:55 withdrawal → Rescue Recovery replans · 1:15 fresh approval → dispatch · 1:35 live agent + consent/BYOK · 1:50 impact + close.
- Otari fields: account email (Harshit supplies in form only) + 1–2 sentence genuine problem/improvement from real testing.

## 18. Final submission readiness verdict

**NOT READY — FAIL/BLOCKED today; recoverable well before deadline.**
Local foundation verified strong (87/87 tests, runtime identical, conformance files
PASS ×4, secrets clean, safety/privacy logic sound with one P1 form bug). Readiness
is gated on deployment + live verification + submission package, in that order.
No conformance PASS, live-AI, or browser-compatibility claim is made by this audit.

---

# Phase 1 deliverables A–F

## A. Project inventory
345 files/13 MB. Four deploy roots `agentified/{rescuemesh,seva-kitchen-alpha,
hope-tiffin-beta,swiftseva-riders}` (84+75+75+75 files); preserved `sites/`
prototype 9 files untouched; `shared/` core+demo-data (hash-identical copies ×4);
`scripts/` check/package/serve/origins.local; `tests/` 4 files (63 tests) +
per-site agent tests (24); `docs/` 9 files; root README/CHECK_SITES/ZIP_CONTENTS/
plans. Networks: `rescuemesh_coordinator` (+dispatch_guardian), `seva_kitchen_alpha`,
`hope_tiffin_beta`, `swiftseva_riders`. No git, no production config. (§4)

## B. Official requirements checklist
§2 matrix (30 items): PASS 3 (India jurisdiction, new project, licences) ·
PARTIAL 13 · FAIL/BLOCKED 10 (registration, URLs, description, video ×4,
screenshots, Otari fields, Stage 1) · NOT TESTED/manual 4. Deadline
11 Jan 2027 21:30 IST; Stage 1 gate then 4 equally-weighted Stage 2 criteria.

## C. Issue list P0–P3
§14: P0 ×3 (deployment, Devpost package, live verification unknown) ·
P1 ×3 (private-form leak, partial-plan dead flow, H/L + browser gate untested) ·
P2 ×9 groups · P3 ×1 group. No static P0 code defect found.

## D. Test baseline
§13: `check_all --partner` exit 0, 87/87, partner OK all directions, build/--check
×4; conformance local file PASS ×4 (22+1 WARN), page BLOCKED (no Chrome), model
NOT TESTED; E2E A–O 7 PASS/6 PARTIAL/2 NOT TESTED; secret scan clean; zero file
content changes from baseline.

## E. Missing information
Production URLs (×4) · GitHub repo · Vercel projects · Devpost registration ·
Otari account/email/credit/feedback · eligibility attestation · screenshots ·
video · description approval · spec/checker-version confirmation · open-source
licence choice for own code · live-key test window with Harshit.

## F. Safe remediation plan (awaiting Harshit review/approval)
1. **P1 fixes (small, isolated):** private-form `preventDefault`; decide + implement/test partial-plan behaviour; add H (peer unreachable/timeout honest refusal) and L (decline recovery/dispatch state-unchanged) tests.
2. **P2 fixes:** explorer `tools` extraction; packaging origin-desync guard; contrast/focus colours; skip-link/validation/dialog focus; no-JS link hrefs; security headers (without breaking bridge framing/CORS); defer assistant boot; Three coarse/connection gate; NGO origin pinning + duplicate/idempotency tests; docs corrections.
3. **Deploy (Harshit approval + accounts):** GitHub push → 4 Vercel projects → stamp production origins → rebuild → `check_all --partner` → redeploy.
4. **Verify live:** official conformance checker on all 4 HTTPS URLs (page + model, state key use); browser click-through desktop/mobile; live BYOK consent/peer/recovery flow; fix failures, rerun.
5. **Submission package:** description, screenshots, own-voice video, Otari fields, Devpost submit by 9 Jan target; keep live through judging.
Approval gates respected: no architecture/runtime/permission/consent changes, no
deployment, no destructive ops without Harshit's explicit approval.

---

# Phase 2 — Approved remediation (25 Dec 2026, Harshit approved P1+P2 fixes)

Baseline before fixes: `check_all --partner` exit 0, 87/87 tests.
After fixes: **`check_all --partner` exit 0, 98/98 tests** (74 regression/unit/interop
incl. 11 new + agent 6/6 ×4), `check_partner` OK every direction, build/`--check` ×4
exit 0, secret scan zero hits. No deployment; no architecture/runtime/permission/
consent changes; runtime byte-identical; `sites/` untouched.

## Bugs fixed (§14 numbering)
- **P1 #4 Privacy form leak — FIXED.** Submit handler `preventDefault()` first,
  validated save, aria-live feedback; defence in depth `method="post"` + private
  inputs have no `name`, so even no-JS cannot serialise address/phone into a URL.
  Regression test with sentinel values absent from public state/plan/audit.
- **P1 #5 Partial/no-alternative plan — FIXED.** `createRescuePlan` surfaces labelled
  partial plans (unmet meals + reasons); partial approval requires explicit unmet
  acknowledgement; zero-allocation cannot dispatch; dispatch covers allocated
  portion only; never claims full allocation/delivery. Normal 40/40 + Rescue
  Recovery preserved. Cases B/K now PASS at logic level.
- **P1 #6 H/L tests + approval gate — FIXED at logic level.** H: fetch-stubbed
  unreachable/timeout/HTTP/invalid-JSON/invalid-manifest → honest refusal, no
  fabricated offer. L: reject recovery/dispatch leaves state byte-identical.
  Approval gate test: dispatch without plan/version/idempotency refused.
  **Browser human-approval gate remains NOT TESTED** (no browser in VM) — PARTIAL.
- **P2 #7 Network Explorer — FIXED.** Reads generated `tools[]` (agents vs website
  tools vs peer URLs); verified against all 4 network JSONs.
- **P2 #8 Packaging origin desync — FIXED.** `origins.production.json`, if present,
  is auto-used by packaging + check_all with clear logging; invalid/non-HTTPS
  refused. Not yet exercised with a real production file (would stamp repo).
- **P2 #9 Contrast — FIXED (computed).** Muted `#6E594C` 5.50/5.19/6.46 (ivory/sand/
  paper); peer focus `#96512E` 5.00/4.72/5.88; SwiftSeva accent-ink `#54687A`
  4.83/4.56/5.68. All AA. Visual/browser verification NOT TESTED.
- **P2 #10 Skip-link/validation/dialog focus — FIXED statically.** Skip-link focus
  moves on all 7 pages; generic validation association (aria-invalid/describedby,
  focus to field/summary, never steals on non-user errors); assistant modal focus
  restore; menu focus steals fixed; main reduced-motion live-listen. Heuristic
  validation association; live runtime modal unverified — PARTIAL.
- **P2 #11 No-JS links — FIXED.** Zero `href="#"`; peer links stampable placeholders
  rewritten by JS; no hardcoded localhost main links.
- **P2 #12 Security headers — PARTIAL.** nosniff, Referrer-Policy, Permissions-Policy
  global; X-Frame-Options SAMEORIGIN on visitor pages only, bridge stays frameable;
  CSP **report-only** (enforcing untested in browser would risk BYOK/peer/bridge/
  sandbox; tighten + enforce after deployed browser verification). CORS preserved.
- **P2 #13 Eager assistant + Three gate — FIXED statically.** Assistant runtime lazy
  boots on visibility/Ask/hash; Three skips coarse-pointer/save-data/slow-connection
  before fetching ~431 KB gzip. Browser click-through NOT TESTED.
- **P2 #14 Peer hardening — FIXED.** NGO `sourceNetworkUrl` pinned by network path;
  malformed replies refuse; duplicate offerId/refs idempotent; `celsius:null`
  explicit test. (Agentified duplicate reserve/assign in peer stores: duplicate
  refs covered at coordinator level; live window duplicate still NOT TESTED.)
- **P2 #15 Docs — FIXED.** README/ZIP_CONTENTS/DESIGN_SYSTEM corrections incl.
  headers/CSP-RO, lazy boot, Three gate, packaging guard, BYOK hostname caveat.
- P3 touch targets improved (44px inputs/labels/footer/AI pill); other P3s remain.

## Updated verdicts
- E2E A–O logic level: **11 PASS · 4 PARTIAL · 0 NOT TESTED** (F app recovery path,
  G live malformed free-text, M browser dialog gate, N live duplicate windows remain
  PARTIAL). Live cross-origin agent collaboration: still **NOT TESTED**.
- Submission readiness: still **FAIL/BLOCKED** — P0s unchanged (not deployed, Devpost
  package missing, live conformance/peer verification unknown). PARTIALs above are
  not rounded up to PASS.
- Remaining: deploy (GitHub + 4 Vercel, Harshit accounts) → stamp origins → live
  conformance checker (page+model) → browser/BYOK verification → enforce CSP →
  screenshots/video/description → Devpost submit target 9 Jan 2027.

---

# Phase 3 — AI chatbox + anti-flicker + bug sweep (25 Dec 2026)

- **Chatbox (all 7 pages):** "Ask the … Agent" now opens a slide-over panel
  (`chatbox.js` per site) instead of navigating. The panel hosts the official
  runtime mount `#agent-app`: on command/peer pages the existing mount moves
  into the panel on first open (placeholder + reopen button left in section);
  on main home/restaurant/network a mount is created in-panel and `site.js`
  lazy-boots it on open. Quick-prompt chips, deterministic Guide answers
  labelled "Guide · not AI", API-key guidance (Otari/OpenRouter, paste only
  in ⚙ AI model settings), demo shortcut where present, Escape/close/focus
  trap + restore, aria dialog, mobile full-height sheet, reduced-motion
  static. Live AI remains official-runtime + visitor BYOK only; no embedded
  key, no faked realtime replies. **Browser/live-AI verification: PARTIAL**
  (no browser/key in VM; static + logic verification only).
- **Flicker root causes:** full-page reloads with reveal `opacity:0`+blur on
  above-fold content, font swap (swap + no preload), no critical background
  (white flash), nav indicator positioned after layout. Fixes: inline
  critical sand background, font preloads, above-fold reveals shown
  immediately (below-fold only animate), `@view-transition{navigation:auto}`
  progressive enhancement (reduced-motion off), prefetch hints for main
  pages. Browser visual verification PARTIAL.
- **Bug sweep:** duplicate IDs none, missing local links none, `href="#"`
  none, untyped buttons only intentional dialog form submits. Privacy,
  partial-plan and reject fixes preserved.
- **Verification:** `node --check` clean (chatbox/motion ×4);
  `check_all --partner` all steps passed (98/98); secret scan clean.
  P0 unchanged: deployment, Devpost, live conformance/BYOK verification.

## Phase 4 — ⚙ AI model settings gear for every visitor (2026-12-25)

- Prominent labelled **⚙ AI model settings** button (icon+text, 44px, aria-label)
  in the chatbox header on all 7 pages, visible without scrolling incl. mobile,
  plus matching buttons in the AI-assistance/assistant sections (main home +
  command, all three peers) and `#ai-settings` deep link.
- Clicking boots the official assistant (gear carries the site.js intent class)
  and opens/focuses the official runtime `details.ns-settings` disclosure
  (Connect with Otari US/EU, Connect with OpenRouter, or paste key → Save and
  start), retrying every 100 ms for up to ~8 s while the runtime loads, then
  focusing Connect with Otari / the key field. Escape inside settings closes
  settings and refocuses the gear; Escape elsewhere closes the panel.
- First-visit key strip under the header explains the 3 steps and that the key
  stays in the visitor's browser; it hides once status reports Live AI
  connected. No parallel key storage — official runtime settings/localStorage
  only, no embedded keys.
- Fallback: if the runtime cannot load (e.g. check-preview), the panel shows
  clear Guide instructions for the deployed/local site instead of a dead button.
- Also fixed: pages without an assistant section (home/restaurant/network)
  now pre-host the mount so site.js lazy-boot finds `#agent-app` on Ask.
- Verification: `node --check` clean chatbox ×4; `check_all --partner`
  **all steps passed** (98/98); secret scan clean; main pages/chatbox/styles
  served HTTP 200. **PARTIAL:** real key entry + Connect with Otari still need
  real-browser verification by Harshit on the local/deployed site; no key was
  used or stored by this change.

## Phase 5 — Hosted assistant + tickets (2026-12-26)

- Added Vercel serverless `api/chat.js`, `api/tickets.js`, `api/tickets/export.js` (+ `_lib.js`) on main site: hosted RescueMesh AI via env `OTARI_API_KEY` only (exposed chat key never used/stored; revocation documented), ticket numbers, optional Google Sheets webhook for durable records, admin-token `.xlsx` export, rate limits, CORS restriction.
- Chatbox gains hosted mode + ticket form on main site; official BYOK agent preserved for conformance. Peer sites unchanged.
- **PARTIAL/NOT TESTED live:** needs Vercel deployment + new rotated key in env + Sheets webhook for durable records. Local static demo unchanged.


## Phase 6 — Vercel deployment finalization (2026-12-26)
- Four vercel.json audited: headers/CORS/security/bridge framing/CSP report-only; main api functions configured (chat/tickets/export/health, bom1). .vercelignore per site; .env.example names only; GET /api/health reports configured booleans, no secrets.
- Origins stamping tested in temp copy with dummy HTTPS origins: 26 authored files stamped, peer URLs/allowed origins updated, check_all --partner all steps passed (107 checks) after fixing a test that hardcoded the local main origin. Real tree remains on localhost origins; no dummy origins committed.
- DEPLOY_VERCEL.md runbook added. Still NOT deployed: GitHub/Vercel accounts, env vars, live conformance/chat/ticket verification pending Harshit.
