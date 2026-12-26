# Hosted RescueMesh AI

Visitors chat with **RescueMesh AI** with no key of their own. The owner's
Otari key lives **only** in Vercel server environment variables and is used
by `agentified/rescuemesh/api/chat.js`. It is never sent to browsers.
The official BYOK agent (under **Advanced** → ⚙ AI model settings) remains
for Open Agentic Web conformance; hosted mode is additional and clearly labelled.

## Key safety
- Never paste an API key in chat, code, screenshots, or a zip.
- If a key was ever exposed, revoke it in Otari immediately and create a new
  key named `rescuemesh-hosted` with a small spend cap (e.g. \$5) and expiry.

## Vercel setup (main project only)
Project Settings → Environment Variables (Production + Preview):
- `OTARI_API_KEY` = the rotated capped key (server-only; do NOT prefix `NEXT_PUBLIC_`)
- `OTARI_MODEL` = `openai/gpt-oss-120b` (optional)
- `ALLOWED_ORIGIN` = your production origin, e.g. `https://rescuemesh-coordinator.vercel.app` (optional; same-origin always allowed)

Redeploy after adding variables. Local static demo works without them
(hosted chat then shows a clear "not configured" fallback).

## API
- `POST /api/chat` `{messages:[{role,content}]}` → `{reply}`.
  Caps: last 12 messages, 2000 chars each, 700 output tokens, 30s timeout,
  20 messages/min/IP (in-memory best-effort; add Vercel Firewall / Upstash
  rate limiting for serious production abuse control). CORS: same-origin,
  `ALLOWED_ORIGIN`, or localhost only.
- `GET /api/health` → `{ok, service, configured: {otariKey, otariModel, allowedOrigin}, model}`.
  Booleans only — never returns secrets.

## Cost, abuse & privacy
- You pay for hosted chat usage: keep the Otari spend cap low, watch Otari
  Activity, and rotate the key if usage spikes.
- Rate limits are per-instance best-effort; enable Vercel Firewall bot
  protection for public launch.
- Assistant is instructed never to ask for secrets/addresses/payment details
  and to label demo data synthetic.
