import { clientIp, cors, createTicket, rateLimit, readJson, sendJson } from "./_lib.js";
export default async function handler(req, res) {
  if (!cors(req, res)) return sendJson(res, 403, { error: "Origin not allowed." });
  if (req.method === "OPTIONS") return sendJson(res, 204, {});
  if (req.method !== "POST") return sendJson(res, 405, { error: "POST only." });
  if (!rateLimit(`ticket:${clientIp(req)}`, { limit: 5, windowMs: 600000 }))
    return sendJson(res, 429, { error: "Too many tickets. Please wait a few minutes." });
  let body; try { body = await readJson(req); } catch { return sendJson(res, 400, { error: "Invalid JSON body." }); }
  const result = await createTicket(body);
  if (!result.ok) return sendJson(res, result.status, { errors: result.errors });
  return sendJson(res, result.status, { ticketNumber: result.ticket.ticketNumber, status: result.ticket.status,
    createdAt: result.ticket.createdAt, duplicate: !!result.duplicate, durable: result.durable, warning: result.warning || null });
}
