import { loadParkingStatus } from "./api.mjs";
import { startPolling } from "./polling.mjs";
import { renderMap, renderZoneCard } from "./render.mjs";
import { filterSlots, pickStatus, resolveZoneId, summarizeSlots, summarizeZones } from "./status.mjs";

const $ = (id) => document.getElementById(id);
const REFRESH_MS = 30000;
const clockText = () => new Date().toLocaleTimeString("id-ID", { hour12: false });
const FILTER_ON = "status-filter-btn px-3 py-1.5 rounded-md text-xs font-bold bg-white text-[#111827] border border-gray-200";
const FILTER_OFF = "status-filter-btn px-3 py-1.5 rounded-md text-xs font-semibold text-gray-600 hover:text-[#111827]";

const state = { zones: [], slots: [], zoneId: "ALL", status: "ALL", query: "" };

function render() {
  const stats = summarizeSlots(state.slots);
  $("stat-total").textContent = stats.total;
  $("stat-available").textContent = stats.available;
  $("stat-occupied").textContent = stats.occupied;
  $("stat-occupancy").textContent = `${stats.occupancyPct}%`;
  $("zone-count").textContent = `${state.zones.length} Zona Aktif`;

  document.querySelectorAll(".status-filter-btn").forEach((btn) => {
    const active = btn.dataset.status === state.status;
    btn.className = active ? FILTER_ON : FILTER_OFF;
    btn.setAttribute("aria-pressed", String(active));
  });

  // Render ulang mengganti kartu zona; kembalikan fokus agar navigasi keyboard tidak terputus.
  const focusedZone = document.activeElement?.closest?.("[data-zone]")?.dataset.zone;
  $("zone-summary-grid").innerHTML = summarizeZones(state.zones, state.slots)
    .map((summary) => renderZoneCard(summary, state.zoneId === summary.zone.id))
    .join("");
  if (focusedZone) $("zone-summary-grid").querySelector(`[data-zone="${CSS.escape(focusedZone)}"]`)?.focus();

  const visible = filterSlots(state.slots, state);
  const visibleZones = state.zoneId === "ALL" ? state.zones : state.zones.filter((z) => z.id === state.zoneId);
  $("parking-map-container").innerHTML = renderMap(visibleZones, visible);
  $("slot-count-label").textContent = `Menampilkan ${visible.length} slot`;
}

function fillZoneSelect() {
  const select = $("filter-zone");
  const options = state.zones.map((z) => [`${z.name} — ${z.desc}`, z.id]);
  const signature = JSON.stringify(options);
  if (select.dataset.signature !== signature) {
    select.replaceChildren(new Option("Semua Zona", "ALL"), ...options.map(([label, id]) => new Option(label, id)));
    select.dataset.signature = signature;
  }
  select.value = state.zoneId;
}

function bindEvents() {
  $("filter-zone").addEventListener("change", (e) => {
    state.zoneId = e.target.value;
    render();
  });
  $("status-filter-group").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-status]");
    if (!btn) return;
    state.status = btn.dataset.status;
    render();
  });
  $("search-slot").addEventListener("input", (e) => {
    state.query = e.target.value;
    render();
  });
  $("zone-summary-grid").addEventListener("click", (e) => {
    const card = e.target.closest("[data-zone]");
    if (!card) return;
    state.zoneId = state.zoneId === card.dataset.zone ? "ALL" : card.dataset.zone;
    $("filter-zone").value = state.zoneId;
    render();
  });
}

function tickClock() {
  $("live-clock").textContent = `${clockText()} WIB`;
}

let loading = false;

async function load({ initial = false } = {}) {
  if (loading) return;
  loading = true;
  if (initial) $("load-state").classList.remove("hidden");
  try {
    const data = pickStatus(state.source ? state : null, await loadParkingStatus());
    const kept = data === state;
    if (!kept) {
      Object.assign(state, { zones: data.zones, slots: data.slots, source: data.source, updatedAt: clockText() });
      state.zoneId = resolveZoneId(state.zones, state.zoneId);
    }
    $("load-state").classList.add("hidden");
    $("demo-banner").classList.toggle("hidden", state.source !== "demo");
    $("last-updated").textContent = kept
      ? `Gagal memperbarui — menampilkan data terakhir (${state.updatedAt} WIB)`
      : `Diperbarui ${state.updatedAt} WIB`;
    fillZoneSelect();
    render();
  } finally {
    loading = false;
  }
}

bindEvents();
tickClock();
setInterval(tickClock, 1000);
startPolling(load, { intervalMs: REFRESH_MS });
load({ initial: true });
