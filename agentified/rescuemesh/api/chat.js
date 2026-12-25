import { callOtari, clientIp, cors, rateLimit, readJson, sendJson, shapeChat } from "./_lib.js";
export default async function handler(req, res) {
  if (!cors(req, res)) return sendJson(res, 403, { error: "Origin not allowed." });
  if (req.method === "OPTIONS") return sendJson(res, 204, {});
  if (req.method !== "POST") return sendJson(res, 405, { error: "POST only." });
  if (!rateLimit(`chat:${clientIp(req)}`, { limit: 20 })) return sendJson(res, 429, { error: "Too many messages. Please wait a minute." });
  let body; try { body = await readJson(req); } catch { return sendJson(res, 400, { error: "Invalid JSON body." }); }
  const { messages, errors } = shapeChat(body);
  if (errors) return sendJson(res, 400, { error: errors[0] });
  const result = await callOtari(messages);
  if (!result.ok) return sendJson(res, result.status, { error: result.error });
  const suggestTicket = result.reply.includes("[[CREATE_TICKET]]");
  return sendJson(res, 200, { reply: result.reply.replaceAll("[[CREATE_TICKET]]", "").trim(), suggestTicket });
}
