import { cors, healthStatus, sendJson } from "./_lib.js";
export default async function handler(req, res) {
  if (!cors(req, res)) return sendJson(res, 403, { error: "Origin not allowed." });
  if (req.method !== "GET") return sendJson(res, 405, { error: "GET only." });
  return sendJson(res, 200, healthStatus(process.env, req));
}
