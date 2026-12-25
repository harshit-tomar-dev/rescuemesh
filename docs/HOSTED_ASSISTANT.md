# Hosted RescueMesh AI + Tickets

Visitors chat with **RescueMesh AI** with no key of their own. The owner's
Otari key lives **only** in Vercel server environment variables and is used
by `agentified/rescuemesh/api/chat.js`. It is never sent to browsers.
The official BYOK agent (⚙ AI model settings) remains for hackathon
conformance; hosted mode is additional and clearly labelled.

## ⚠️ First: revoke the exposed key
A key was pasted in chat and must be treated as compromised.
1. otari.ai → API keys → **delete/revoke that key now**.
2. Create a **new** key named `rescuemesh-hosted`, set a **small spend cap**
   (e.g. $5) and expiry.
3. Never paste the new key in chat, code, screenshots, or the zip.

## Vercel setup (main project only)
Project Settings → Environment Variables (Production + Preview):
- `OTARI_API_KEY` = the new rotated key (server-only; do NOT prefix NEXT_PUBLIC_)
- `OTARI_MODEL` = `openai/gpt-oss-120b` (optional)
- `ADMIN_EXPORT_TOKEN` = a long random string you invent (for Excel export)
- `TICKET_WEBHOOK_URL` = Google Sheets Apps Script URL (below, for durable records)
- `ALLOWED_ORIGIN` = your production origin, e.g. `https://rescuemesh-coordinator.vercel.app` (optional; same-origin always allowed)
Redeploy after adding variables. Local static demo works without them
(hosted chat then shows a clear "not configured" fallback).

## API
- `POST /api/chat` `{messages:[{role,content}]}` → `{reply, suggestTicket}`.
  Caps: last 12 messages, 2000 chars each, 700 output tokens, 30s timeout,
  20 messages/min/IP (in-memory best-effort; add Vercel Firewall / Upstash
  rate limiting for serious production abuse control). CORS: same-origin,
  `ALLOWED_ORIGIN`, or localhost only.
- `POST /api/tickets` `{name?,contact?,category,priority,subject,message,aiSummary?,idempotencyKey?}`
  → `{ticketNumber: "RM-YYYYMMDD-XXXX", status:"Open", durable, warning}`.
  Limit 5 tickets/10min/IP.
- `GET /api/tickets/export` with header `x-admin-token: <ADMIN_EXPORT_TOKEN>`
  → real `.xlsx` (Ticket Number, Created, Name, Contact, Category, Priority,
  Status, Subject, Message, AI Summary). Note: exports the server's in-memory
  copy; the Google Sheet (below) is the durable master record.

## Automated Google Sheet records (durable)
Without `TICKET_WEBHOOK_URL`, tickets live only in server memory and can be
lost on redeploy/cold start — the API says so honestly. For automatic sheet
records:
1. Create a Google Sheet "RescueMesh Tickets" with header row:
   Ticket Number | Created | Name | Contact | Category | Priority | Status | Subject | Message | AI Summary
2. Extensions → Apps Script, paste:
```js
function doPost(e) {
  const t = JSON.parse(e.postData.contents);
  SpreadsheetApp.getActiveSpreadsheet().getSheets()[0].appendRow([
    t.ticketNumber, t.createdAt, t.name, t.contact, t.category,
    t.priority, t.status, t.subject, t.message, t.aiSummary]);
  return ContentService.createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}
```
3. Deploy → Web app → Execute as **Me**, access **Anyone** → copy the `/exec` URL.
4. Set it as `TICKET_WEBHOOK_URL` in Vercel and redeploy. Every ticket now
   lands in the sheet automatically; download it anytime as Excel
   (File → Download → .xlsx) or use the admin export endpoint.

## Cost, abuse & privacy
- You pay for hosted chat usage: keep the Otari spend cap low, watch Otari
  Activity, rotate the key if usage spikes.
- Rate limits are per-instance best-effort; enable Vercel Firewall bot
  protection for public launch.
- Tickets may contain names/contacts: keep the Sheet private, share only
  with people who handle support, delete old tickets you no longer need.
- Assistant is instructed never to ask for secrets/addresses/payment details
  and to label demo data synthetic.
