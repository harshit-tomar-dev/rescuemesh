// SwiftSeva Riders (transport peer site) — plain pre-agentification prototype.
// UI and future agent runtime share App.page.getState / checkRiders / assignRider.
// Rider answers are deterministic and grounded in tonight's roster below.

const state = {
  site: "SwiftSeva Riders",
  demoData: true,
  riders: [
    { id: "aarav", name: "Aarav", vehicle: "Motorbike", capacityMeals: 50, insulatedBox: true, etaMinutes: 18, available: true },
    { id: "meera", name: "Meera", vehicle: "Bicycle", capacityMeals: 20, insulatedBox: true, etaMinutes: 12, available: true },
    { id: "rohan", name: "Rohan", vehicle: "Auto-rickshaw", capacityMeals: 80, insulatedBox: false, etaMinutes: 28, available: true },
  ],
  assignments: [],
};

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

/** Pure rider evaluation against a roster snapshot. */
export function evaluateRiders(riders, input = {}) {
  const meals = Number.parseInt(input.meals, 10);
  const needsInsulated = input.needsInsulated !== false;
  const pickupArea = String(input.pickupArea ?? "").trim();
  if (!Number.isInteger(meals) || meals < 1) {
    return { ok: false, reason: "Meals must be a positive whole number.", meals, needsInsulated, pickupArea, matches: [] };
  }
  const matches = riders
    .map((rider) => {
      const reasons = [];
      const blockers = [];
      if (!rider.available) blockers.push("Already assigned to another rescue tonight.");
      if (rider.capacityMeals >= meals) {
        reasons.push(`Capacity: can carry ${rider.capacityMeals} meals; this pickup has ${meals}.`);
      } else {
        blockers.push(`Can carry ${rider.capacityMeals} meals; this pickup has ${meals}.`);
      }
      if (!needsInsulated || rider.insulatedBox) {
        reasons.push(rider.insulatedBox ? "Insulated box: yes." : "Insulated box: not required for this pickup.");
      } else {
        blockers.push("No insulated box for temperature-sensitive food.");
      }
      reasons.push(`ETA to ${pickupArea || "the pickup area"}: about ${rider.etaMinutes} minutes by ${rider.vehicle.toLowerCase()}.`);
      return { ...rider, eligible: blockers.length === 0, reasons, blockers };
    })
    .sort((a, b) => Number(b.eligible) - Number(a.eligible) || a.etaMinutes - b.etaMinutes);
  const eligible = matches.filter((r) => r.eligible);
  return {
    ok: eligible.length > 0,
    reason: eligible.length
      ? ""
      : `No rider can carry ${meals} meals${needsInsulated ? " with an insulated box" : ""} tonight.`,
    meals,
    needsInsulated,
    pickupArea,
    matches,
    bestRider: eligible[0] ?? null,
  };
}

export const App = {
  page: {
    getState() {
      return {
        site: state.site,
        demoData: true,
        riders: state.riders.map((r) => ({ ...r })),
        availableRiders: state.riders.filter((r) => r.available).length,
        assignments: state.assignments.map((a) => ({ ...a })),
      };
    },

    checkRiders(input) {
      const result = evaluateRiders(state.riders, input);
      if (!result.ok) return { ok: false, reason: result.reason, ...result };
      return { ok: true, ...result };
    },

    /** The UI must show an explicit confirmation dialog before calling this. */
    assignRider(input = {}) {
      const rider = state.riders.find((r) => r.id === input.riderId);
      if (!rider) return { ok: false, reason: "Choose a rider from tonight's roster first." };
      const check = evaluateRiders([rider], input);
      if (!check.ok) {
        const blockers = check.matches[0]?.blockers ?? [check.reason];
        return { ok: false, reason: `${rider.name} cannot take this pickup: ${blockers.join(" ")}`, blockers };
      }
      const assignment = {
        code: `SS-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        riderId: rider.id,
        rider: rider.name,
        meals: check.meals,
        needsInsulated: check.needsInsulated,
        pickupArea: check.pickupArea || "Pickup area to confirm",
        etaMinutes: rider.etaMinutes,
        assignedAt: new Date().toISOString(),
      };
      rider.available = false;
      state.assignments.push(assignment);
      renderAll();
      return {
        ok: true,
        assignment: { ...assignment },
        message: `${rider.name} assigned. Assignment code ${assignment.code}. Exact address is shared only after dispatch is confirmed on RescueMesh.`,
      };
    },
  },
};

// ---------- Browser UI ----------

const inBrowser = typeof document !== "undefined";
const $ = (id) => (inBrowser ? document.getElementById(id) : null);
let pendingAssignment = null;

function renderAll() {
  if (!inBrowser) return;
  const available = state.riders.filter((r) => r.available).length;
  $("riders-chip").textContent = available ? `${available} rider${available === 1 ? "" : "s"} on` : "All riders assigned";
  $("riders-chip").className = available ? "status-chip" : "status-chip status-busy";
  $("rider-summary").innerHTML = state.riders
    .map((rider) => `
      <div class="rider-row">
        <span class="rider-avatar" aria-hidden="true">${escapeHtml(rider.name[0])}</span>
        <div>
          <strong>${escapeHtml(rider.name)}</strong>
          <span>${escapeHtml(rider.vehicle)} · carries ${rider.capacityMeals} meals · ${rider.insulatedBox ? "insulated box" : "no insulated box"} · ETA ${rider.etaMinutes} min</span>
        </div>
        <span class="status-chip ${rider.available ? "" : "status-busy"}">${rider.available ? "Available" : "Assigned"}</span>
      </div>`)
    .join("");
  const select = $("assign-rider");
  const previous = select.value;
  select.innerHTML = state.riders
    .map((rider) => `<option value="${rider.id}" ${rider.available ? "" : "disabled"}>${escapeHtml(rider.name)} — ${escapeHtml(rider.vehicle)}, carries ${rider.capacityMeals}, ETA ${rider.etaMinutes} min${rider.available ? "" : " (assigned)"}</option>`)
    .join("");
  if ([...select.options].some((o) => o.value === previous && !o.disabled)) select.value = previous;
}

function showResult(id, ok, html) {
  const el = $(id);
  el.className = `result ${ok ? "is-ok" : "is-bad"}`;
  el.innerHTML = html;
}

function readCheckForm() {
  const data = new FormData($("check-form"));
  return {
    meals: data.get("meals"),
    pickupArea: data.get("pickupArea"),
    needsInsulated: data.get("needsInsulated") === "on",
  };
}

function readAssignForm() {
  const data = new FormData($("assign"));
  return {
    riderId: data.get("riderId"),
    meals: data.get("meals"),
    pickupArea: data.get("pickupArea"),
    needsInsulated: data.get("needsInsulated") === "on",
  };
}

function initUi() {
  if (!inBrowser) return;
  window.App = App;
  renderAll();

  $("check-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = readCheckForm();
    const result = App.page.checkRiders(input);
    if (result.ok) {
      const best = result.bestRider;
      showResult("check-result", true,
        `<p><strong>${escapeHtml(best.name)} can carry this</strong> — ${escapeHtml(best.vehicle.toLowerCase())}, ${best.insulatedBox ? "insulated box, " : ""}ETA about ${best.etaMinutes} minutes.</p>
         <ul>${result.matches.map((r) => `<li>${escapeHtml(r.name)}: ${r.eligible ? "can carry this pickup" : escapeHtml(r.blockers.join(" "))}</li>`).join("")}</ul>`);
      $("assign-rider").value = best.id;
      $("assign-meals").value = result.meals;
      $("assign-area").value = input.pickupArea;
      $("assign-insulated").checked = input.needsInsulated;
    } else {
      showResult("check-result", false,
        `<p><strong>No rider can take this pickup tonight.</strong></p>
         <ul>${result.matches.map((r) => `<li>${escapeHtml(r.name)}: ${escapeHtml(r.blockers.join(" ") || "not eligible")}</li>`).join("")}</ul>`);
    }
  });

  $("assign").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = readAssignForm();
    const rider = state.riders.find((r) => r.id === input.riderId);
    const check = evaluateRiders(rider ? [rider] : [], input);
    if (!rider || !check.ok) {
      const blockers = check.matches[0]?.blockers ?? ["Choose an available rider first."];
      showResult("assign-result", false,
        `<p><strong>Assignment not possible.</strong></p><ul>${blockers.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>`);
      return;
    }
    pendingAssignment = input;
    $("confirm-details").innerHTML = `
      <dt>Rider</dt><dd>${escapeHtml(rider.name)} · ${escapeHtml(rider.vehicle)}${rider.insulatedBox ? " · insulated box" : ""}</dd>
      <dt>Meals</dt><dd>${check.meals} meals</dd>
      <dt>Pickup area</dt><dd>${escapeHtml(check.pickupArea)}</dd>
      <dt>ETA</dt><dd>About ${rider.etaMinutes} minutes</dd>
      <dt>Exact address</dt><dd>Shared only after dispatch is confirmed on RescueMesh</dd>`;
    $("confirm-dialog").showModal();
  });

  $("confirm-assign-button").addEventListener("click", (event) => {
    event.preventDefault();
    const result = App.page.assignRider(pendingAssignment ?? {});
    pendingAssignment = null;
    $("confirm-dialog").close();
    if (result.ok) {
      showResult("assign-result", true,
        `<p><strong>${escapeHtml(result.assignment.rider)} assigned ✓</strong> Assignment code <strong>${result.assignment.code}</strong> · ETA about ${result.assignment.etaMinutes} minutes to ${escapeHtml(result.assignment.pickupArea)}.</p>
         <p>Exact address stays hidden until dispatch is confirmed on RescueMesh. Demo assignment — no real rider was dispatched.</p>`);
    } else {
      showResult("assign-result", false, `<p><strong>Assignment refused.</strong> ${escapeHtml(result.reason)}</p>`);
    }
  });
}

initUi();
