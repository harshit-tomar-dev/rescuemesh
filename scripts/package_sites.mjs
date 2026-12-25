// Package the four RescueMesh sites: copy shared modules into each site,
// verify the vendored official runtime is byte-identical to the skill runtime,
// and optionally stamp production origins into authored files.
//
// Usage:
//   node scripts/package_sites.mjs                 # production origins if
//     scripts/origins.production.json exists, else local origins
//   node scripts/package_sites.mjs --origins scripts/origins.production.json
//
// Guard against desync: once production origins are stamped, a plain
// packaging run must NOT silently revert authored files (including the
// freshly copied js/demo-data.js) to localhost. So when
// scripts/origins.production.json exists it is used automatically;
// delete/rename that file only when deliberately returning to local.
//
// origins.production.json maps site folder -> final Vercel origin, e.g.
//   {"rescuemesh":"https://rescuemesh.vercel.app", ...}
// Stamping replaces the known local origin strings in AUTHORED files only
// (never runtime/, never generated *.network.json / discovery / bridge files).
// After stamping, rebuild every network with build_network.mjs so generated
// files are regenerated, never hand-edited. See docs/DEPLOYMENT.md.
import { cp, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const skillDir = process.env.AGENTIFY_SKILL_DIR
  || path.resolve(root, "../agentic-web/skills/agentify-website");
const SITES = ["rescuemesh", "seva-kitchen-alpha", "hope-tiffin-beta", "swiftseva-riders"];
const LOCAL = JSON.parse(await readFile(path.join(root, "scripts/origins.local.json"), "utf8"));

const args = process.argv.slice(2);
let origins = LOCAL;
const productionOriginsFile = path.join(root, "scripts/origins.production.json");
const oi = args.indexOf("--origins");
const originsFile = oi >= 0 ? path.resolve(args[oi + 1])
  : existsSync(productionOriginsFile) ? productionOriginsFile : null;
if (originsFile) {
  origins = JSON.parse(await readFile(originsFile, "utf8"));
  for (const site of SITES) {
    if (!origins[site] || !/^https:\/\//.test(origins[site])) {
      console.error(`origins file ${originsFile} must give an https origin for ${site}; refusing to package (would desync stamped origins)`);
      process.exit(2);
    }
  }
  console.log(oi >= 0
    ? `package_sites: using production origins from ${originsFile} (--origins)`
    : "package_sites: scripts/origins.production.json exists — preserving stamped production origins (not reverting to localhost)");
} else {
  console.log("package_sites: no scripts/origins.production.json — using local origins");
}

async function hashTree(dir, base = dir, out = {}) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await hashTree(full, base, out);
    else if (entry.isFile()) {
      out[path.relative(base, full)] = createHash("sha256")
        .update(await readFile(full)).digest("hex");
    }
  }
  return out;
}

// 1. Copy shared modules into each site (self-contained deployable roots).
for (const site of SITES) {
  for (const file of ["core.js", "demo-data.js"]) {
    await cp(path.join(root, "shared", file),
      path.join(root, "agentified", site, "js", file));
  }
}
console.log("shared/ copied into 4 sites (js/core.js, js/demo-data.js)");

// 2. Verify vendored runtime byte-identical to the official skill runtime.
const skillRuntime = path.join(skillDir, "runtime");
if (!existsSync(skillRuntime)) {
  console.error(`official skill runtime not found at ${skillRuntime}; set AGENTIFY_SKILL_DIR`);
  process.exit(2);
}
const expected = await hashTree(skillRuntime);
for (const site of SITES) {
  const actual = await hashTree(path.join(root, "agentified", site, "runtime"));
  const names = new Set([...Object.keys(expected), ...Object.keys(actual)]);
  const diffs = [...names].filter((n) => expected[n] !== actual[n]);
  if (diffs.length) {
    console.error(`${site}/runtime differs from official runtime: ${diffs.join(", ")}`);
    process.exit(1);
  }
  console.log(`${site}/runtime byte-identical to official runtime (${Object.keys(expected).length} files)`);
}

// 3. Stamp origins into authored files (skip runtime + generated artifacts).
const GENERATED = [/\.network\.json$/, /^agent-mcp\.json$/,
  /^\.well-known\//, /^bridge\/action-bridge\.html$/, /^bridge\/agent-manifest\.json$/,
  /^runtime\//, /^tests\//];
async function stampTree(dir, base, replacements) {
  let changed = 0;
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(base, full).replace(/\\/g, "/");
    if (entry.isDirectory()) { changed += await stampTree(full, base, replacements); continue; }
    if (!/\.(html|css|js|json|hocon|md)$/.test(entry.name)) continue;
    if (GENERATED.some((re) => re.test(rel))) continue;
    let text = await readFile(full, "utf8");
    const before = text;
    for (const [from, to] of replacements) text = text.split(from).join(to);
    if (text !== before) { await writeFile(full, text); changed += 1; }
  }
  return changed;
}
const replacements = SITES
  .filter((s) => origins[s] !== LOCAL[s])
  .map((s) => [LOCAL[s], origins[s].replace(/\/$/, "")]);
if (replacements.length) {
  let total = 0;
  for (const site of SITES) {
    total += await stampTree(path.join(root, "agentified", site),
      path.join(root, "agentified", site), replacements);
  }
  console.log(`stamped production origins into ${total} authored file(s); now rebuild networks`);
} else {
  console.log("local origins in place (no stamping needed)");
}
console.log("package_sites: OK");
