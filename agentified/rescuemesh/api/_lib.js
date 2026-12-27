// Shared helpers for hosted RescueMesh AI assistant.
// SECURITY: The Gateway credential stays in the server function.
// Never embed a key in code, client JS, repo, or zip. A key pasted in
// chat is compromised: revoke it in Otari and create a new capped key.
export const SYSTEM_PROMPT = `You are RescueMesh AI, the hosted assistant on the RescueMesh website.
RescueMesh ("Good food deserves another destination") is an open agentic surplus-food rescue network built for the Cognizant Open Agentic Web Challenge. Four independent agentic websites: RescueMesh coordinator, Seva Kitchen Alpha (NGO, capacity 25 + 15 recovery window), Hope Tiffin Beta (NGO, dairy-free, capacity 15, rejects milk batches), SwiftSeva Riders (volunteer transport).
Operation Evening Harvest demo: 40 vegetarian meals = 25 to Seva + 15 to Hope; milk batch B1 rejected by Hope; rider assigned; human approval required before dispatch. Rescue Recovery: if Hope withdraws, 15 meals become unmet, the coordinator replans into Seva's second window, shows a before/after diff and requires fresh human approval; it never silently dispatches.
Rules you must follow:
- All demo data is SYNTHETIC. Never claim real donations, real NGO/rider availability, GPS tracking, or completed deliveries.
- Food safety and allocation are deterministic code, never AI opinion. Unknown safety information blocks allocation.
- Help with: how RescueMesh works, running the demo, the four peer sites, agent consent/human approval, API-key/BYOK mode, and deployment basics.
- Politely refuse unrelated or harmful requests and steer back to RescueMesh.
- Never ask for or accept API keys, passwords, exact home addresses, or payment details. If a user pastes a secret, tell them to revoke/rotate it immediately and do not repeat it.
- Be concise, warm and clear. Use short paragraphs or bullets.`;
const store = globalThis.__rmRate || (globalThis.__rmRate = { hits: new Map() });
export const _store = store;
export function clean(v, max) { return String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max); }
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
  res.setHeader("Access-Control-Allow-Headers", "content-type");
  return ok || !origin;
}
const DEFAULT_MODEL = "google/gemini-3.1-flash-lite";

function provider(env) {
  if (env.RESCUEMESH_PROVIDER === "otari") return {
    provider: "Otari", model: env.OTARI_MODEL?.trim() || "openai/gpt-oss-120b",
    endpoint: "https://api.otari.ai/api/v1/chat/completions"
  };
  if (env.GEMINI_API_KEY) return {
    provider: "Google Gemini", model: "gemini-3.1-flash-lite",
    endpoint: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
  };
  return {
    provider: "Vercel AI Gateway", model: env.RESCUEMESH_MODEL || DEFAULT_MODEL,
    endpoint: "https://ai-gateway.vercel.sh/v1/chat/completions"
  };
}

// Vercel supplies a rotating workload identity for each function invocation.
// Never use a visitor's Authorization header or a credential from the request body.
export function gatewayAuth(req, env = process.env) {
  return env.AI_GATEWAY_API_KEY || (env.VERCEL === "1" && req.headers?.["x-vercel-oidc-token"]) || env.VERCEL_OIDC_TOKEN;
}

export function healthStatus(env = process.env, req = {}) {
  return {
    ok: true,
    service: "rescuemesh-hosted-assistant",
    configured: {
      otariCredential: Boolean(env.OTARI_API_KEY),
      geminiCredential: Boolean(env.GEMINI_API_KEY),
      gatewayCredential: Boolean(gatewayAuth(req, env)),
      allowedOrigin: Boolean(env.ALLOWED_ORIGIN),
    },
    provider: provider(env).provider,
    model: provider(env).model,
  };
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
  const msgs = Array.isArray(body?.messages) ? body.messages : [];
  const cleanMsgs = msgs.slice(-12).map((m) => ({
    role: m?.role === "assistant" ? "assistant" : "user",
    content: clean(m?.content, 2000),
  })).filter((m) => m.content);
  if (!cleanMsgs.length || cleanMsgs[cleanMsgs.length - 1].role !== "user")
    return { errors: ["messages must end with a user message"] };
  const context = {};
  const snapshot = body.snapshot || {};
  for (const key of ["total", "placed", "unmet", "hope", "seva", "version"]) {
    const n = snapshot[key];
    if (Number.isSafeInteger(n) && n >= 0 && n <= 1000000) context[key] = n;
  }
  if (["idle", "listing-ready", "offers-recorded", "safety-refused", "awaiting-approval", "recovery-needed", "dispatched", "completed"].includes(snapshot.status)) {
    context.status = snapshot.status;
  }
  const prompt = SYSTEM_PROMPT + "\nYou are read-only. Never claim to have changed state or contacted peers. The following browser-reported synthetic counts supersede example numbers. Missing values are unknown. No external live data. " + JSON.stringify(context);
  return { messages: [{ role: "system", content: prompt }, ...cleanMsgs] };
}
export async function callGateway(messages, req, env = process.env, fetchFn = fetch) {
  const target = provider(env);
  const token = target.provider === "Otari" ? env.OTARI_API_KEY?.trim() : env.GEMINI_API_KEY || gatewayAuth(req, env);
  if (!token) return { ok: false, status: 503, error: "Hosted AI is unavailable. The local project guide is available." };
  try {
    const r = await fetchFn(target.endpoint, {
      method: "POST", redirect: "error",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ model: target.model, messages, max_tokens: 650 }),
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) {
      // Keep credentials, prompts and provider response bodies out of deployment logs.
      if (r.status === 400 && target.provider === "Otari") {
        const problem = (await r.text()).toLowerCase();
        const tags = ["api key","invalid","model","not found","not available","not supported","not allowed","missing","organization","credit","billing","quota","budget","authentication","token","balance","insufficient","max_tokens","request","provider","permission","region","authorization","expired","disabled","limit","reasoning","access","payment","no active","no eligible","policy","scope","deactivated","workspace","unauthorized","required","format","malformed","blocked"];
        console.warn("Otari request categories", tags.filter(tag => problem.includes(tag)).join(","));
      }
      if (r.status === 403) {
        const error = await r.json().catch(() => ({}));
        const message = String(error?.error?.message || "");
        const category = /payment method|credit card/i.test(message) ? "payment method required"
          : /free tier|free-tier/i.test(message) ? "model tier restriction"
          : /policy|allowlist/i.test(message) ? "team restriction" : "access denied";
        console.warn("Hosted chat access", category);
      }
      console.warn("Hosted chat upstream HTTP status", r.status);
      return { ok: false, status: 502, error: "AI provider error. Please try again shortly." };
    }
    const data = await r.json();
    const reply = clean(data?.choices?.[0]?.message?.content, 6000);
    if (!reply) return { ok: false, status: 502, error: "AI returned an empty reply. Please try again." };
    return { ok: true, reply };
  } catch { return { ok: false, status: 502, error: "AI provider unreachable or timed out. Please try again." }; }
}
