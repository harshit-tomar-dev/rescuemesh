// Shared helpers for hosted RescueMesh assistant + tickets.
// SECURITY: the Otari key is read ONLY from server env OTARI_API_KEY.
// Never embed a key in code, client JS, repo, or zip. A key pasted in
// chat is compromised: revoke it in Otari and create a new capped key.
export const SYSTEM_PROMPT = `You are RescueMesh AI, the hosted assistant on the RescueMesh website.
RescueMesh ("Good food deserves another destination") is an open agentic surplus-food rescue network built for the Cognizant Open Agentic Web Challenge. Four independent agentic websites: RescueMesh coordinator, Seva Kitchen Alpha (NGO, capacity 25 + 15 recovery window), Hope Tiffin Beta (NGO, dairy-free, capacity 15, rejects milk batches), SwiftSeva Riders (volunteer transport).
Operation Evening Harvest demo: 40 vegetarian meals = 25 to Seva + 15 to Hope; milk batch B1 rejected by Hope; rider assigned; human approval required before dispatch. Rescue Recovery: if Hope withdraws, 15 meals become unmet, the coordinator replans into Seva's second window, shows a before/after diff and requires fresh human approval; it never silently dispatches.
Rules you must follow:
- All demo data is SYNTHETIC. Never claim real donations, real NGO/rider availability, GPS tracking, or completed deliveries.
- Food safety and allocation are deterministic code, never AI opinion. Unknown safety information blocks allocation.
- Help with: how RescueMesh works, running the demo, the four peer sites, agent consent/human approval, API-key/BYOK mode, deployment basics, and support tickets.
- If the user reports a problem, wants human help, or you cannot resolve their issue, offer to create a support ticket and tell them to use the "Create ticket" button in this panel (or include the exact marker [[CREATE_TICKET]] at the end of your reply so the UI can prompt them).
- Politely refuse unrelated or harmful requests and steer back to RescueMesh.
- Never ask for or accept API keys, passwords, exact home addresses, or payment details. If a user pastes a secret, tell them to revoke/rotate it immediately and do not repeat it.
- Be concise, warm and clear. Use short paragraphs or bullets.`;
export const CATEGORIES = ["General question", "Demo help", "Food listing", "NGO / capacity", "Transport", "Technical issue", "Partnership", "Other"];
export const PRIORITIES = ["Low", "Normal", "High", "Urgent"];
const store = globalThis.__rmTickets || (globalThis.__rmTickets = { tickets: [], byIdem: new Map(), seq: 0, hits: new Map() });
export const _store = store;
export function clean(v, max) { return String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max); }
export function validateTicket(body = {}) {
  const t = {
    name: clean(body.name, 80), contact: clean(body.contact, 120),
    category: CATEGORIES.includes(body.category) ? body.category : "General question",
    priority: PRIORITIES.includes(body.priority) ? body.priority : "Normal",
    subject: clean(body.subject, 140), message: clean(body.message, 3000),
    aiSummary: clean(body.aiSummary, 500),
    idempotencyKey: clean(body.idempotencyKey, 80),
  };
  const errors = [];
  if (t.subject.length < 3) errors.push("subject is required (min 3 characters)");
  if (t.message.length < 5) errors.push("message is required (min 5 characters)");
  if (t.contact && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t.contact) && !/^[+\d][\d\s-]{6,}$/.test(t.contact))
    errors.push("contact must be a valid email or phone");
  return { ticket: t, errors };
}
export function ticketNumber(date = new Date(), seq = 1) {
  const d = date.toISOString().slice(0, 10).replace(/-/g, "");
  return `RM-${d}-${String(seq).padStart(4, "0")}`;
}
export async function createTicket(body, env = process.env, fetchFn = fetch) {
  const { ticket, errors } = validateTicket(body);
  if (errors.length) return { ok: false, status: 400, errors };
  if (ticket.idempotencyKey && store.byIdem.has(ticket.idempotencyKey))
    return { ok: true, status: 200, duplicate: true, ticket: store.byIdem.get(ticket.idempotencyKey) };
  store.seq += 1;
  const record = { ticketNumber: ticketNumber(new Date(), store.seq), createdAt: new Date().toISOString(),
    status: "Open", name: ticket.name, contact: ticket.contact, category: ticket.category,
    priority: ticket.priority, subject: ticket.subject, message: ticket.message, aiSummary: ticket.aiSummary };
  let durable = false, webhookError = null;
  if (env.TICKET_WEBHOOK_URL) {
    try {
      const r = await fetchFn(env.TICKET_WEBHOOK_URL, { method: "POST",
        headers: { "content-type": "application/json" }, body: JSON.stringify(record),
        signal: AbortSignal.timeout(8000) });
      durable = r.ok; if (!r.ok) webhookError = `webhook responded ${r.status}`;
    } catch { webhookError = "webhook unreachable"; }
  }
  store.tickets.push(record);
  if (ticket.idempotencyKey) store.byIdem.set(ticket.idempotencyKey, record);
  return { ok: true, status: 201, ticket: record, durable,
    warning: durable ? null : "Stored in server memory only (not durable). Configure TICKET_WEBHOOK_URL for automated sheet records." + (webhookError ? ` (${webhookError})` : "") };
}
export function rateLimit(ip, { limit = 20, windowMs = 60000, now = Date.now() } = {}) {
  const key = ip || "unknown";
  const hits = (store.hits.get(key) || []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) { store.hits.set(key, hits); return false; }
  hits.push(now); store.hits.set(key, hits); return true;
}
export function clientIp(req) {
  const h = req.headers || {};
  return String(h["x-forwarded-for"] || h["x-real-ip"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
}
export function cors(req, res, env = process.env) {
  const origin = req.headers?.origin || "";
  const allowed = env.ALLOWED_ORIGIN || "";
  const selfHost = req.headers?.host ? `${req.headers["x-forwarded-proto"] || "https"}://${req.headers.host}` : "";
  const ok = origin && (origin === allowed || origin === selfHost || /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(origin));
  if (ok) { res.setHeader("Access-Control-Allow-Origin", origin); res.setHeader("Vary", "Origin"); }
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "content-type, x-admin-token");
  return ok || !origin;
}
export function healthStatus(env = process.env) {
  return { ok: true, service: "rescuemesh-hosted-assistant",
    configured: { otariKey: Boolean(env.OTARI_API_KEY), otariModel: Boolean(env.OTARI_MODEL),
      adminExport: Boolean(env.ADMIN_EXPORT_TOKEN), ticketWebhook: Boolean(env.TICKET_WEBHOOK_URL),
      allowedOrigin: Boolean(env.ALLOWED_ORIGIN) },
    model: env.OTARI_MODEL || "openai/gpt-oss-120b (default)",
    ticketStorage: env.TICKET_WEBHOOK_URL ? "webhook (durable sheet)" : "in-memory (not durable)" };
}
export function sendJson(res, status, obj) {
  res.statusCode = status; res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store"); res.end(JSON.stringify(obj));
}
export async function readJson(req, maxBytes = 32768) {
  if (req.body && typeof req.body === "object") return req.body;
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > maxBytes) throw new Error("body too large"); chunks.push(c); }
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : {};
}
export function shapeChat(body = {}) {
  const msgs = Array.isArray(body.messages) ? body.messages : [];
  const cleanMsgs = msgs.slice(-12).map((m) => ({
    role: m?.role === "assistant" ? "assistant" : "user",
    content: clean(m?.content, 2000),
  })).filter((m) => m.content);
  if (!cleanMsgs.length || cleanMsgs[cleanMsgs.length - 1].role !== "user")
    return { errors: ["messages must end with a user message"] };
  return { messages: [{ role: "system", content: SYSTEM_PROMPT }, ...cleanMsgs] };
}
export async function callOtari(messages, env = process.env, fetchFn = fetch) {
  if (!env.OTARI_API_KEY) return { ok: false, status: 503, error: "Hosted AI is not configured yet (server env OTARI_API_KEY missing). Use the Guide or BYOK agent mode." };
  try {
    const r = await fetchFn("https://api.otari.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${env.OTARI_API_KEY}` },
      body: JSON.stringify({ model: env.OTARI_MODEL || "openai/gpt-oss-120b", messages, max_tokens: 700, temperature: 0.4 }),
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) return { ok: false, status: 502, error: "AI provider error. Please try again shortly." };
    const data = await r.json();
    const reply = clean(data?.choices?.[0]?.message?.content, 6000);
    if (!reply) return { ok: false, status: 502, error: "AI returned an empty reply. Please try again." };
    return { ok: true, reply };
  } catch { return { ok: false, status: 502, error: "AI provider unreachable or timed out. Please try again." }; }
}
// Minimal real .xlsx (OOXML zip, stored entries) — no dependencies.
const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function zipStore(files) {
  const parts = [], central = []; let offset = 0;
  for (const [name, text] of files) {
    const data = Buffer.from(text, "utf8"), nameBuf = Buffer.from(name, "utf8"), crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    parts.push(local, nameBuf, data);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(data.length, 20); cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28); cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const cenSize = central.reduce((a, b) => a + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cenSize, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...central, end]);
}
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const EXPORT_COLUMNS = ["Ticket Number", "Created", "Name", "Contact", "Category", "Priority", "Status", "Subject", "Message", "AI Summary"];
export function ticketsToXlsx(tickets) {
  const rows = [EXPORT_COLUMNS, ...tickets.map((t) => [t.ticketNumber, t.createdAt, t.name, t.contact, t.category, t.priority, t.status, t.subject, t.message, t.aiSummary])];
  const sheetRows = rows.map((row, i) => `<row r="${i + 1}">${row.map((v, j) =>
    `<c r="${String.fromCharCode(65 + j)}${i + 1}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`).join("")}</row>`).join("");
  return zipStore([
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Tickets" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`],
    ["xl/worksheets/sheet1.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`],
  ]);
}
