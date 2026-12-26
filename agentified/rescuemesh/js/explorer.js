// RescueMesh Network Explorer: fetches each peer's public agent manifest
// (CORS) and displays what it actually publishes. This is discovery/display
// only — it is NOT an agent call and needs no consent card. Contacting a peer
// agent happens through the assistant, with consent, in the visitor's browser.
import { PEERS } from './demo-data.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

export function peerArtifacts(peer) {
  let origin = '', networkName = '';
  try {
    const u = new URL(peer.networkUrl);
    const isSelf = (peer.id === 'rescuemesh-main' || peer.networkName === 'rescuemesh_coordinator')
      && typeof globalThis.location?.origin === 'string'
      && /^https?:\/\//.test(globalThis.location.origin);
    origin = isSelf ? globalThis.location.origin : u.origin;
    networkName = u.pathname.split('/').filter(Boolean).pop() || '';
  } catch { /* malformed peer URL: links below stay empty and status says so */ }
  return {
    origin, networkName,
    manifestUrl: origin ? `${origin}/agent-manifest.json` : '',
    networkFileUrl: origin && networkName ? `${origin}/${networkName}.network.json` : '',
    linksUrl: origin ? `${origin}/links.json` : '',
    discoveryUrl: origin ? `${origin}/.well-known/nsdeploy.json` : '',
  };
}

async function fetchJson(url, timeoutMs = 5000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    return { ok: true, data: await res.json() };
  } catch (err) {
    return { ok: false, error: err?.name === 'AbortError'
      ? 'timed out after 5s' : 'unreachable (offline, not running, or CORS blocked)' };
  } finally { clearTimeout(timer); }
}

function networksOf(manifest) {
  const n = manifest?.networks;
  if (Array.isArray(n)) return n;
  if (n && typeof n === 'object') return Object.entries(n).map(([name, v]) => ({ name, ...v }));
  return [];
}

/**
 * Extract agents / website tools / peer URLs from a resolved network file.
 * The generated `<network>.network.json` has no `agents` key: its `tools`
 * array mixes agent entries (with `instructions`/`function`, whose own
 * `tools` list may name peer network URLs) and website-tool entries
 * (with `toolbox`). A legacy `agents` key is still honoured if present.
 */
export function extractNetworkInfo(networkFile, manifest) {
  const agents = [];
  const websiteTools = [];
  const peerUrls = new Set();
  const addUrl = (v) => { if (typeof v === 'string' && /^https?:\/\//.test(v)) peerUrls.add(v); };

  const legacy = networkFile?.agents;
  if (Array.isArray(legacy)) {
    for (const a of legacy) { if (a?.name || a?.id) agents.push(a.name || a.id); }
  } else if (legacy && typeof legacy === 'object') {
    agents.push(...Object.keys(legacy));
  }

  for (const entry of Array.isArray(networkFile?.tools) ? networkFile.tools : []) {
    if (!entry || typeof entry !== 'object') { addUrl(entry); continue; }
    if (entry.toolbox) {
      if (entry.name) websiteTools.push(entry.name);
    } else if (entry.instructions || entry.function) {
      if (entry.name) agents.push(entry.name);
      for (const t of Array.isArray(entry.tools) ? entry.tools : []) addUrl(t);
    } else if (entry.name && !agents.includes(entry.name)) {
      // Unknown tool shape: surface its name rather than dropping it.
      websiteTools.push(entry.name);
    }
    addUrl(entry.url);
  }
  for (const p of manifest?.allowed_peers || manifest?.allowedPeers || []) addUrl(p);
  return {
    agents: [...new Set(agents)],
    websiteTools: [...new Set(websiteTools)],
    peerUrls: [...peerUrls].slice(0, 12),
  };
}

/** Fetch one peer's public artifacts. Never throws; failures are reported. */
export async function fetchPeerManifest(peer) {
  const art = peerArtifacts(peer);
  const checkedAt = new Date().toISOString();
  if (!art.manifestUrl) {
    return { peer, ...art, ok: false, error: 'peer network URL is not a valid URL', checkedAt };
  }
  const manifestRes = await fetchJson(art.manifestUrl);
  if (!manifestRes.ok) {
    return { peer, ...art, ok: false, error: manifestRes.error, checkedAt };
  }
  const manifest = manifestRes.data;
  const networks = networksOf(manifest);
  const network = networks.find((n) => n.name === art.networkName) || networks[0] || null;
  let agents = [], websiteTools = [], peerUrls = [], networkFileError = null;
  if (art.networkFileUrl) {
    const nf = await fetchJson(art.networkFileUrl);
    if (nf.ok) ({ agents, websiteTools, peerUrls } = extractNetworkInfo(nf.data, manifest));
    else networkFileError = nf.error;
  }
  return {
    peer, ...art, ok: true, checkedAt, manifest, networks,
    networkName: network?.name || art.networkName,
    frontAgent: network?.front_man || network?.frontAgent || network?.front_agent || null,
    agents, websiteTools, peerUrls, networkFileError,
    sampleQueries: manifest?.sample_queries || network?.sample_queries || [],
  };
}

function peerCard(result) {
  const { peer } = result;
  const rawLinks = [
    ['agent-manifest.json', result.manifestUrl],
    [`${result.networkName || 'network'}.network.json`, result.networkFileUrl],
    ['links.json', result.linksUrl],
    ['.well-known/nsdeploy.json', result.discoveryUrl],
  ].filter(([, href]) => href)
    .map(([label, href]) => `<li><a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a></li>`)
    .join('');
  const status = result.ok
    ? '<span class="peer-status ok">Manifest reachable</span>'
    : `<span class="peer-status bad">Not reachable — ${esc(result.error || 'unknown error')}</span>`;
  const detail = result.ok ? `
    <ul class="tight">
      <li><strong>Network:</strong> <code>${esc(result.networkName || '—')}</code></li>
      <li><strong>Front agent:</strong> ${esc(result.frontAgent || 'not stated in manifest')}</li>
      <li><strong>Agents:</strong> ${result.agents.length ? result.agents.map(esc).join(', ') : 'not listed / network file unreadable' +
        (result.networkFileError ? ` (${esc(result.networkFileError)})` : '')}</li>
      ${result.websiteTools?.length ? `<li><strong>Website tools:</strong> ${result.websiteTools.map(esc).join(', ')}</li>` : ''}
      <li><strong>Networks in manifest:</strong> ${result.networks.map((n) => esc(n.name)).join(', ') || 'none'}</li>
      ${result.peerUrls.length ? `<li><strong>Peer / tool URLs found:</strong><br>${result.peerUrls.map((u) => `<code>${esc(u)}</code>`).join('<br>')}</li>` : ''}
    </ul>` : `<p class="muted">Nothing was contacted beyond this public manifest fetch, and no agent ran.
      If this is a local demo, check that peer site is being served on its own origin.</p>`;
  return `<article class="card">
    <p class="eyebrow">${esc(peer.role || 'Peer site')}</p>
    <h3>${esc(peer.name || peer.id || 'Peer')}</h3>
    <p>${status}<br><span class="small muted">Checked ${esc(new Date(result.checkedAt).toLocaleTimeString())} · discovery fetch only, not an agent call</span></p>
    ${detail}
    <p><strong>Network URL:</strong><br><code>${esc((result.origin && result.networkName ? `${result.origin}/${result.networkName}` : peer.networkUrl) || '')}</code></p>
    <p class="controls">
      ${peer.pageUrl ? `<a class="btn secondary" href="${esc(peer.pageUrl)}" target="_blank" rel="noopener noreferrer">Open site</a>` : ''}
    </p>
    <h4>Raw public artifacts</h4>
    <ul class="tight">${rawLinks || '<li>None derivable from the network URL.</li>'}</ul>
  </article>`;
}

/** Render the explorer into `el`, fetching all peers. Returns the results. */
export async function renderExplorer(el, peers = PEERS) {
  if (!el || typeof document === 'undefined') return [];
  el.innerHTML = '<p role="status">Fetching public manifests from each peer origin…</p>';
  const results = await Promise.all((peers || []).map((p) => fetchPeerManifest(p)));
  if (el.isConnected) {
    el.innerHTML = `<div class="grid cols2">${results.map(peerCard).join('')}</div>`;
  }
  return results;
}
export default renderExplorer;
