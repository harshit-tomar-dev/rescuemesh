// Seva Kitchen (NGO peer site) — plain pre-agentification prototype.
// UI and future agent runtime share App.page.getState / checkCapacity / reserveCapacity.
// Capacity answers are deterministic and grounded in tonight's board below.

const state = {
  site: "Seva Kitchen",
  demoData: true,
  area: "HAL 2nd Stage, Bengaluru (demo)",
  totalMealsTonight: 80,
  reservedMeals: 20,
  accepts: ["veg", "non-veg"],
  storage: "Hot-holding + cold storage",
  servingWindow: "7:00–10:30 pm",
  closesInMinutes: 240,
  reservations: [],
};

function availableMeals() {
  return state.totalMealsTonight - state.reservedMeals;
}

function closesAt(now = new Date()) {
  return new Date(now.getTime() + state.closesInMinutes * 60000);
}

function formatTime(date) {
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

/** Pure capacity evaluation against a capacity snapshot. */
export function evaluateCapacity(snapshot, input = {}, now = new Date()) {
  const meals = Number.parseInt(input.meals, 10);
  const dietary = input.dietary === "non-veg" ? "non-veg" : "veg";
  const arrival = input.arrivalAt ? new Date(input.arrivalAt) : null;
  const reasons = [];
  const blockers = [];

  if (!Number.isInteger(meals) || meals < 1) {
    blockers.push("Meals must be a positive whole number.");
  } else if (meals <= snapshot.availableMeals) {
    reasons.push(`Capacity: ${snapshot.availableMeals} meals of room tonight; you are bringing ${meals}.`);
  } else {
    blockers.push(`Only ${snapshot.availableMeals} meals of room left tonight; this request is for ${meals}.`);
  }

  if (snapshot.accepts.includes(dietary)) {
    reasons.push(`Dietary fit: accepting ${dietary === "veg" ? "vegetarian" : "non-vegetarian"} food tonight.`);
  } else {
    blockers.push(`Not accepting ${dietary} food tonight.`);
  }

  const closing = new Date(now.getTime() + snapshot.closesInMinutes * 60000);
  if (!arrival || Number.isNaN(arrival.getTime())) {
    blockers.push("Expected arrival time is required.");
  } else if (arrival > closing) {
    blockers.push(`Arrival ${formatTime(arrival)} is after closing at ${formatTime(closing)}.`);
  } else {
    reasons.push(`Timing: arrival ${formatTime(arrival)} is before closing at ${formatTime(closing)}.`);
  }

  return {
    ok: blockers.length === 0,
    meals,
    dietary,
    arrivalAt: arrival && !Number.isNaN(arrival.getTime()) ? arrival.toISOString() : null,
    closesAt: closing.toISOString(),
    availableMeals: snapshot.availableMeals,
    reasons,
    blockers,
    reason: blockers.join(" "),
  };
}

function snapshot() {
  return {
    availableMeals: availableMeals(),
    accepts: [...state.accepts],
    closesInMinutes: state.closesInMinutes,
  };
}

export const App = {
  page: {
    getState() {
      return {
        site: state.site,
        demoData: true,
        area: state.area,
        totalMealsTonight: state.totalMealsTonight,
        reservedMeals: state.reservedMeals,
        availableMeals: availableMeals(),
        accepts: [...state.accepts],
        storage: state.storage,
        servingWindow: state.servingWindow,
        closesAt: closesAt().toISOString(),
        reservations: state.reservations.map((r) => ({ ...r })),
      };
    },

    checkCapacity(input) {
      const result = evaluateCapacity(snapshot(), input);
      if (!result.ok) return { ok: false, reason: result.reason, ...result };
      return { ok: true, ...result };
    },

    /** The UI must show an explicit confirmation dialog before calling this. */
    reserveCapacity(input = {}) {
      const name = String(input.name ?? "").trim();
      if (!name) return { ok: false, reason: "Restaurant / donor name is required to reserve capacity." };
      const check = App.page.checkCapacity(input);
      if (!check.ok) return check;
      const reservation = {
        code: `SK-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        name,
        meals: check.meals,
        dietary: check.dietary,
        arrivalAt: check.arrivalAt,
        reservedAt: new Date().toISOString(),
      };
      state.reservedMeals += check.meals;
      state.reservations.push(reservation);
      renderAll();
      return {
        ok: true,
        reservation: { ...reservation },
        availableMeals: availableMeals(),
        message: `Reserved room for ${check.meals} ${check.dietary} meals. Reservation code ${reservation.code}.`,
      };
    },
  },
};

// ---------- Browser UI ----------

const inBrowser = typeof document !== "undefined";
const $ = (id) => (inBrowser ? document.getElementById(id) : null);
let pendingReservation = null;

function renderAll() {
  if (!inBrowser) return;
  $("available-meals").textContent = availableMeals();
  $("total-meals").textContent = `${state.totalMealsTonight} meals`;
  $("reserved-meals").textContent = `${state.reservedMeals} meals`;
  $("capacity-fill").style.width = `${Math.round((state.reservedMeals / state.totalMealsTonight) * 100)}%`;
  $("capacity-track").setAttribute("aria-label", `${state.reservedMeals} of ${state.totalMealsTonight} meals reserved tonight`);
  $("open-chip").textContent = availableMeals() > 0 ? `Open till ${formatTime(closesAt())}` : "Full tonight";
  $("open-chip").className = availableMeals() > 0 ? "status-chip" : "status-chip status-bad";
}

function showResult(id, ok, html) {
  const el = $(id);
  el.className = `result ${ok ? "is-ok" : "is-bad"}`;
  el.innerHTML = html;
}

function toLocalInputValue(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function readCheckForm() {
  const data = new FormData($("check-form"));
  return { meals: data.get("meals"), dietary: data.get("dietary"), arrivalAt: data.get("arrivalAt") };
}

function readReserveForm() {
  const data = new FormData($("reserve"));
  return {
    name: data.get("name"),
    meals: data.get("meals"),
    dietary: data.get("dietary"),
    arrivalAt: data.get("arrivalAt"),
  };
}

function initUi() {
  if (!inBrowser) return;
  window.App = App;
  const arrivalDefault = toLocalInputValue(new Date(Date.now() + 45 * 60000));
  $("check-arrival").value = arrivalDefault;
  $("reserve-arrival").value = arrivalDefault;
  renderAll();

  $("check-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const result = App.page.checkCapacity(readCheckForm());
    if (result.ok) {
      showResult("check-result", true,
        `<p><strong>Yes — we can take ${result.meals} ${result.dietary} meals tonight.</strong></p><ul>${result.reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}</ul>`);
      $("reserve-meals").value = result.meals;
      $("reserve-dietary").value = result.dietary;
      $("reserve-arrival").value = $("check-arrival").value;
    } else {
      showResult("check-result", false,
        `<p><strong>We cannot take this tonight.</strong></p><ul>${result.blockers.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}</ul>`);
    }
  });

  $("reserve").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = readReserveForm();
    if (!String(input.name ?? "").trim()) {
      showResult("reserve-result", false, "<p><strong>Please add the restaurant / donor name first.</strong></p>");
      $("reserve-name").focus();
      return;
    }
    const check = App.page.checkCapacity(input);
    if (!check.ok) {
      showResult("reserve-result", false,
        `<p><strong>Reservation not possible.</strong></p><ul>${check.blockers.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}</ul>`);
      return;
    }
    pendingReservation = input;
    $("confirm-details").innerHTML = `
      <dt>Donor</dt><dd>${escapeHtml(input.name)}</dd>
      <dt>Meals</dt><dd>${check.meals} ${escapeHtml(check.dietary)} meals</dd>
      <dt>Arrival</dt><dd>${formatTime(new Date(check.arrivalAt))} (kitchen closes ${formatTime(new Date(check.closesAt))})</dd>
      <dt>Room after</dt><dd>${check.availableMeals - check.meals} meals left tonight</dd>`;
    $("confirm-dialog").showModal();
  });

  $("confirm-reserve-button").addEventListener("click", (event) => {
    event.preventDefault();
    const result = App.page.reserveCapacity(pendingReservation ?? {});
    pendingReservation = null;
    $("confirm-dialog").close();
    if (result.ok) {
      showResult("reserve-result", true,
        `<p><strong>Reserved ✓</strong> Room held for ${result.reservation.meals} ${result.reservation.dietary} meals from ${escapeHtml(result.reservation.name)}.</p><p>Reservation code <strong>${result.reservation.code}</strong> · ${result.availableMeals} meals of room left tonight. Demo reservation — no real booking was made.</p>`);
    } else {
      showResult("reserve-result", false, `<p><strong>Reservation refused.</strong> ${escapeHtml(result.reason)}</p>`);
    }
  });
}

initUi();
