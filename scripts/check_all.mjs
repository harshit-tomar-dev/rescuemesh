// Run RescueMesh local checks: package, official network build + --check per
// site, Node test suites, and optionally partner checks against locally
// served origins (official serve_site.mjs for CORS).
//
// Usage:
//   node scripts/check_all.mjs              # package + build + tests
//   node scripts/check_all.mjs --partner    # + serve 4 origins, check_partner
//   node scripts/check_all.mjs --build-only
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const skillDir = process.env.AGENTIFY_SKILL_DIR
  || path.resolve(root, "../agentic-web/skills/agentify-website");
const SITES = [
  ["rescuemesh", "rescuemesh_coordinator", "127.0.0.1", 18080, "http://127.0.0.1:18080"],
  ["seva-kitchen-alpha", "seva_kitchen_alpha", "127.0.0.1", 8081, "http://localhost:8081"],
  ["hope-tiffin-beta", "hope_tiffin_beta", "::1", 8082, "http://[::1]:8082"],
  ["swiftseva-riders", "swiftseva_riders", "127.0.0.1", 8083, "http://127.0.0.1:8083"],
];
let failures = 0;
function run(label, cmd, args, opts = {}) {
  console.log(`\n$ ${cmd} ${args.join(" ")}`);
  const r = spawnSync(cmd, args, { cwd: root, stdio: "inherit", ...opts });
  console.log(`[${label}] exit ${r.status}`);
  if (r.status !== 0) failures += 1;
  return r.status === 0;
}

// Packaging guard: if production origins have been stamped, packaging must
// reuse them — otherwise this check would silently desync authored files
// (incl. freshly copied js/demo-data.js) back to localhost.
const productionOrigins = path.join(root, "scripts/origins.production.json");
if (existsSync(productionOrigins)) {
  console.log("check_all: scripts/origins.production.json exists — packaging with stamped production origins (preserving them, not reverting to localhost)");
  console.log("check_all: note --partner still serves/checks local origins; peer allowed_origins stamped for production may make partner checks fail until run against deployed URLs");
  run("package", "node", ["scripts/package_sites.mjs", "--origins", productionOrigins]);
} else {
  console.log("check_all: no scripts/origins.production.json — packaging with local origins");
  run("package", "node", ["scripts/package_sites.mjs"]);
}
for (const [site, network] of SITES) {
  const dir = path.join(root, "agentified", site);
  run(`build ${site}`, "node",
    [path.join(skillDir, "scripts/build_network.mjs"),
     path.join(dir, `${network}.hocon`), "--manifest", path.join(dir, "agent-manifest.json")]);
  run(`build --check ${site}`, "node",
    [path.join(skillDir, "scripts/build_network.mjs"),
     path.join(dir, `${network}.hocon`), "--manifest", path.join(dir, "agent-manifest.json"),
     "--check"]);
}
if (!process.argv.includes("--build-only")) {
  run("regression+unit tests", "node",
    ["--test", "tests/regression/plain-prototype.test.mjs", "tests/unit/core.test.mjs", "tests/interop/local-flow.test.mjs", "tests/interop/rider-flow.test.mjs", "tests/unit/hosted-assistant.test.mjs"]);
  for (const [site] of SITES) {
    run(`agent tests ${site}`, "node",
      ["--test", `agentified/${site}/tests/agentified.test.mjs`]);
  }
}

if (process.argv.includes("--partner")) {
  const servers = SITES.map(([site, , host, port]) => spawn("node",
    [path.join(skillDir, "scripts/serve_site.mjs"),
     path.join(root, "agentified", site), "--host", host, "--port", String(port)],
    { cwd: root, stdio: ["ignore", "pipe", "pipe"] }));
  try {
    await new Promise((r) => setTimeout(r, 2500));
    if (servers.some(server => server.exitCode !== null)) throw new Error("Partner test server failed to start. Check port availability.");
    const mainOrigin = JSON.parse(readFileSync(existsSync(productionOrigins) ? productionOrigins : path.join(root, "scripts/origins.local.json"), "utf8")).rescuemesh;
    for (const [, network, , , origin] of SITES.slice(1)) {
      run(`check_partner main->${network}`, "node",
        [path.join(skillDir, "scripts/check_partner.mjs"),
         `${origin}/${network}`, "--origin", mainOrigin]);
      run(`check_partner callee ${network}`, "node",
        [path.join(skillDir, "scripts/check_partner.mjs"), `${origin}/${network}`]);
    }
    run("check_partner callee rescuemesh_coordinator", "node",
      [path.join(skillDir, "scripts/check_partner.mjs"),
       `${SITES[0][4]}/rescuemesh_coordinator`]);
  } finally {
    for (const s of servers) s.kill("SIGTERM");
  }
}
console.log(failures ? `\ncheck_all: ${failures} failing step(s)` : "\ncheck_all: all steps passed");
process.exit(failures ? 1 : 0);
