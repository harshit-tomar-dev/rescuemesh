# Check the RescueMesh sites on your PC

You need Node.js 22 or newer (check: `node --version`).

Unzip, open a terminal in the `rescuemesh` folder, and run these four
commands in four separate terminals (keep all four running):

```shell
node scripts/serve_local.mjs agentified/rescuemesh --host 127.0.0.1 --port 8080
node scripts/serve_local.mjs agentified/seva-kitchen-alpha --host localhost --port 8081
node scripts/serve_local.mjs agentified/hope-tiffin-beta --host ::1 --port 8082
node scripts/serve_local.mjs agentified/swiftseva-riders --host 127.0.0.1 --port 8083
```

Then open in your browser:

- RescueMesh main: http://127.0.0.1:8080
- Seva Kitchen (NGO Alpha): http://localhost:8081
- Hope Tiffin Trust (NGO Beta): http://[::1]:8082
- SwiftSeva Riders: http://127.0.0.1:8083

## What to check (5 minutes, no API key needed)

1. Main site: landing page, restaurant portal, command centre, network explorer.
2. Command centre: start **Operation Evening Harvest** (labelled deterministic
   demo). Expect 40/40 allocated: Alpha 25, Beta 15, Beta rejects the milk
   batch, rider assigned, approval dialog before dispatch.
3. Trigger **NGO Beta withdrawal**: plan invalidates, unmet 15 replans into
   Alpha's second window, fresh approval required (Rescue Recovery).
4. Beta site: see the milk-batch rejection and the withdrawn toggle.
5. Alpha + SwiftSeva sites: capacity/availability boards and confirm windows.
6. Try an expired/unknown-allergen listing: safety gate must refuse it.

## Live agent chat (optional)

Add your own Otari/OpenRouter key in the site's **AI model settings** only —
never paste it in chat. On localhost the runtime saves keys in a cookie other
local sites can read, so use a low-spending-limit key and delete the saved
setup afterwards.

All organisations, capacities, riders and codes are synthetic demo data.
