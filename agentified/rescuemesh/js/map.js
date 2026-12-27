// RescueMesh route map: custom SVG over demo/public-area coordinates.
// Tries OSRM for calculated route geometry (sample coordinates only, 4s timeout);
// falls back to straight legs labelled as estimates. Never claims GPS or live
// tracking: a calculated route is geometry, progress animation is simulated.
import { PICKUP, NGO_ALPHA, NGO_BETA, VOLUNTEERS } from './demo-data.js';

const OSRM_BASE = 'https://router.project-osrm.org/route/v1/driving/';
const routeCache = new Map(); // key -> {geometry:[[lng,lat]...], distanceKm, durationMin} | null

export function coordOf(obj) {
  if (!obj || typeof obj !== 'object') return null;
  const c = obj.coordinates || obj.coordinate || obj.location?.coordinates || obj.location || obj;
  if (Array.isArray(c) && c.length >= 2 && isFinite(c[0]) && isFinite(c[1])) {
    // GeoJSON order [lng, lat]
    return { lat: Number(c[1]), lng: Number(c[0]) };
  }
  const lat = c.lat ?? c.latitude;
  const lng = c.lng ?? c.lon ?? c.longitude;
  if (isFinite(lat) && isFinite(lng)) return { lat: Number(lat), lng: Number(lng) };
  return null;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function stopsFor(plan, state) {
  const pickup = { id: 'pickup', label: PICKUP?.name || 'Pickup', sub: PICKUP?.area || 'Pickup area (simulated)',
    coord: coordOf(PICKUP), kind: 'pickup' };
  const alpha = { id: NGO_ALPHA?.id || 'ngo-alpha', label: NGO_ALPHA?.name || 'Seva Kitchen',
    sub: 'NGO Alpha (simulated)', coord: coordOf(NGO_ALPHA), kind: 'ngo' };
  const beta = { id: NGO_BETA?.id || 'ngo-beta', label: NGO_BETA?.name || 'Hope Tiffin Trust',
    sub: 'NGO Beta (simulated)', coord: coordOf(NGO_BETA), kind: 'ngo' };
  const all = [pickup, alpha, beta];
  const lines = plan?.lines || [];
  if (!lines.length) return { stops: all, planned: false };
  const destIds = new Set(lines.map((l) => String(l.ngoId || '')));
  const dests = [alpha, beta].filter((s) =>
    destIds.has(String(s.id)) || [...destIds].some((d) =>
      (s === alpha && /alpha|seva/i.test(d)) || (s === beta && /beta|hope/i.test(d))));
  return { stops: [pickup, ...(dests.length ? dests : [alpha, beta])], planned: true };
}

function volunteerFor(plan, state) {
  const id = plan?.transport?.volunteerId || state?.transportOffer?.volunteerId;
  const v = (VOLUNTEERS || []).find((x) => String(x.id) === String(id)) ||
    state?.transportOffer?.volunteer || null;
  if (!v) return null;
  return { name: v.firstName || v.name || 'Volunteer', coord: coordOf(v) };
}

async function fetchOsrmRoute(coords) {
  const key = coords.map((c) => `${c.lng.toFixed(5)},${c.lat.toFixed(5)}`).join(';');
  if (routeCache.has(key)) return routeCache.get(key);
  let result = null;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    const url = `${OSRM_BASE}${key}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      const route = data?.routes?.[0];
      if (route?.geometry?.coordinates?.length > 1) {
        result = { geometry: route.geometry.coordinates,
          distanceKm: route.distance / 1000, durationMin: route.duration / 60 };
      }
    }
  } catch { result = null; /* offline / timeout / CORS: labelled estimate fallback */ }
  routeCache.set(key, result);
  return result;
}

function draw(el, { stops, planned, volunteer, status, route }) {
  const W = 820, H = 500, PAD = 90;
  const pts = stops.filter((s) => s.coord);
  if (volunteer?.coord) pts.push({ coord: volunteer.coord });
  if (!pts.length) {
    el.innerHTML = '<p class="muted">Map unavailable: sample coordinates are missing. ' +
      'The allocation above is unaffected.</p>';
    return;
  }
  let minLat = Math.min(...pts.map((p) => p.coord.lat));
  let maxLat = Math.max(...pts.map((p) => p.coord.lat));
  let minLng = Math.min(...pts.map((p) => p.coord.lng));
  let maxLng = Math.max(...pts.map((p) => p.coord.lng));
  if (route?.geometry) for (const [lng, lat] of route.geometry) {
    minLat = Math.min(minLat, lat); maxLat = Math.max(maxLat, lat);
    minLng = Math.min(minLng, lng); maxLng = Math.max(maxLng, lng);
  }
  const dLat = Math.max(maxLat - minLat, 0.01), dLng = Math.max(maxLng - minLng, 0.01);
  const X = (lng) => PAD + ((lng - minLng) / dLng) * (W - 2 * PAD);
  const Y = (lat) => H - PAD - ((lat - minLat) / dLat) * (H - 2 * PAD);

  const streets = [];
  for (let i = 1; i < 7; i++) {
    streets.push(`<line x1="${(W / 7) * i}" y1="0" x2="${(W / 7) * i - 40}" y2="${H}" stroke="#E7D9C4" stroke-width="10"/>`);
    streets.push(`<line x1="0" y1="${(H / 6) * i}" x2="${W}" y2="${(H / 6) * i - 30}" stroke="#EFE3D3" stroke-width="8"/>`);
  }

  const stopPts = stops.filter((s) => s.coord)
    .map((s) => ({ ...s, x: X(s.coord.lng), y: Y(s.coord.lat) }));
  let legPath = '';
  if (route?.geometry) {
    legPath = route.geometry.map(([lng, lat], i) =>
      `${i ? 'L' : 'M'}${X(lng).toFixed(1)},${Y(lat).toFixed(1)}`).join(' ');
  } else if (stopPts.length > 1) {
    legPath = stopPts.map((s, i) => `${i ? 'L' : 'M'}${s.x.toFixed(1)},${s.y.toFixed(1)}`).join(' ');
  }
  const dispatched = status === 'dispatched' || status === 'completed';
  const legClass = `map-leg${route ? '' : ' estimated'}${planned ? ' reveal' : ''}`;

  const markers = stopPts.map((s, i) => `
    <g>
      <circle cx="${s.x}" cy="${s.y}" r="17" fill="${s.kind === 'pickup' ? '#96512E' : '#5C4033'}"/>
      <text x="${s.x}" y="${s.y + 5}" text-anchor="middle" fill="#F7F1E8" font-weight="700" font-size="14">${i + 1}</text>
      <text class="map-label" x="${s.x}" y="${s.y - 28}" text-anchor="middle">${esc(s.label)}</text>
      <text class="map-sub" x="${s.x}" y="${s.y + 38}" text-anchor="middle">${esc(s.sub)}</text>
    </g>`).join('');

  const vol = volunteer?.coord ? `
    <g>
      <circle cx="${X(volunteer.coord.lng)}" cy="${Y(volunteer.coord.lat)}" r="11" fill="#D9A05B" stroke="#96512E" stroke-width="2"/>
      <text class="map-label" x="${X(volunteer.coord.lng)}" y="${Y(volunteer.coord.lat) - 18}" text-anchor="middle">${esc(volunteer.name)}</text>
      <text class="map-sub" x="${X(volunteer.coord.lng)}" y="${Y(volunteer.coord.lat) + 28}" text-anchor="middle">volunteer start (simulated)</text>
    </g>` : '';

  const routeNote = route
    ? `Calculated route via OSRM from sample coordinates: about ${route.distanceKm.toFixed(1)} km, ` +
      `${Math.round(route.durationMin)} min driving. This is route geometry, not live GPS tracking.`
    : 'Estimated route — routing unavailable (offline, timed out, or blocked). ' +
      'Straight legs between sample coordinates; distances and times are estimates only.';
  const progressNote = dispatched
    ? ' Animated dashes show simulated progress for this simulation, not a rider\u2019s real position.' : '';
  const planNote = planned ? '' : ' No allocation yet — showing the sample pickup and both kitchens.';

  el.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img"
      aria-label="Route map: ${esc(stopPts.map((s) => s.label).join(' to '))}. ${esc(routeNote)}">
      <rect width="${W}" height="${H}" fill="#F1E6D2"/>${streets.join('')}
      ${legPath ? `<path class="${legClass}" d="${legPath}"/>` : ''}
      ${dispatched && legPath ? `<path class="map-progress" d="${legPath}"/>` : ''}
      ${markers}${vol}
    </svg>
    <p class="small muted" data-map-note>${esc(routeNote + progressNote + planNote)}</p>`;
}

/** Render (or re-render) the route map into `el`. Safe offline; never throws. */
export async function renderMap(el, plan, state) {
  if (!el || typeof document === 'undefined') return;
  try {
    const { stops, planned } = stopsFor(plan, state);
    const volunteer = volunteerFor(plan, state);
    const status = state?.status || plan?.status || '';
    // Immediate labelled-estimate paint, then upgrade if OSRM answers.
    draw(el, { stops, planned, volunteer, status, route: null });
    const note = el.querySelector('[data-map-note]');
    if (note) note.textContent = 'Calculating route from sample coordinates… ' + note.textContent;
    const coords = stops.filter((s) => s.coord).map((s) => s.coord);
    if (coords.length > 1 && typeof fetch === 'function') {
      const route = await fetchOsrmRoute(coords);
      if (route && el.isConnected) draw(el, { stops, planned, volunteer, status, route });
      else if (el.isConnected) draw(el, { stops, planned, volunteer, status, route: null });
    }
  } catch {
    try { el.innerHTML = '<p class="muted">Map unavailable right now. The allocation above is unaffected.</p>'; }
    catch { /* element gone */ }
  }
}
export default renderMap;
