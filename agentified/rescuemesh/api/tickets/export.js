import { _store, cors, sendJson, ticketsToXlsx } from "../_lib.js";
export default function handler(req, res) {
  if (!cors(req, res)) return sendJson(res, 403, { error: "Origin not allowed." });
  if (req.method !== "GET") return sendJson(res, 405, { error: "GET only." });
  const token = process.env.ADMIN_EXPORT_TOKEN;
  if (!token) return sendJson(res, 503, { error: "Export not configured (ADMIN_EXPORT_TOKEN missing)." });
  if (req.headers["x-admin-token"] !== token) return sendJson(res, 401, { error: "Admin token required." });
  const buf = ticketsToXlsx(_store.tickets);
  res.statusCode = 200;
  res.setHeader("content-type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("content-disposition", `attachment; filename="rescuemesh-tickets.xlsx"`);
  res.setHeader("cache-control", "no-store");
  res.end(buf);
}
