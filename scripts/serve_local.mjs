// Local preview server for checking the four RescueMesh sites on one PC.
// Usage: node scripts/serve_local.mjs <site-folder> --host 127.0.0.1 --port 8080
// Sends CORS on public agent files so cross-origin peer calls work locally.
// For official checks use the Cognizant skill's serve_site.mjs instead.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const args = process.argv.slice(2);
const root = args[0];
const host = args[args.indexOf("--host") + 1] || "127.0.0.1";
const port = Number(args[args.indexOf("--port") + 1] || 8080);
if (!root) { console.error("Usage: node scripts/serve_local.mjs <site-folder> --host <host> --port <port>"); process.exit(1); }

const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".md": "text/markdown", ".txt": "text/plain" };
const corsPaths = [/\/agent-manifest\.json$/, /\.network\.json$/, /\/links\.json$/, /\/agent-mcp\.json$/, /\/\.well-known\//];

createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (path.endsWith("/")) path += "index.html";
    const file = normalize(join(root, path));
    if (!file.startsWith(normalize(root))) { res.writeHead(403); return res.end("Forbidden"); }
    const info = await stat(file).catch(() => null);
    const target = info?.isDirectory() ? join(file, "index.html") : file;
    const body = await readFile(target);
    const headers = { "Content-Type": types[extname(target)] || "application/octet-stream", "Cache-Control": "no-store" };
    if (corsPaths.some((re) => re.test(path))) headers["Access-Control-Allow-Origin"] = "*";
    res.writeHead(200, headers); res.end(body);
  } catch { res.writeHead(404); res.end("Not found"); }
}).listen(port, host, () => console.log(`Serving ${root} at http://${host.includes(":") ? `[${host}]` : host}:${port}/`));
