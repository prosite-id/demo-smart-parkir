import { loadParkingStatus } from "./api.mjs";
import { renderMap, renderZoneCard } from "./render.mjs";
import { filterSlots, summarizeSlots, summarizeZones } from "./status.mjs";

const $ = (id) => document.getElementById(id);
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

  $("zone-summary-grid").innerHTML = summarizeZones(state.zones, state.slots)
    .map((summary) => renderZoneCard(summary, state.zoneId === summary.zone.id))
    .join("");

  const visible = filterSlots(state.slots, state);
  const visibleZones = state.zoneId === "ALL" ? state.zones : state.zones.filter((z) => z.id === state.zoneId);
  $("parking-map-container").innerHTML = renderMap(visibleZones, visible);
  $("slot-count-label").textContent = `Menampilkan ${visible.length} slot`;
}

function fillZoneSelect() {
  const select = $("filter-zone");
  select.replaceChildren(new Option("Semua Zona", "ALL"));
  state.zones.forEach((z) => select.append(new Option(`${z.name} — ${z.desc}`, z.id)));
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
  $("live-clock").textContent = new Date().toLocaleTimeString("id-ID", { hour12: false }) + " WIB";
}

async function load() {
  $("load-state").classList.remove("hidden");
  const data = await loadParkingStatus();
  Object.assign(state, { zones: data.zones, slots: data.slots });
  $("load-state").classList.add("hidden");
  $("demo-banner").classList.toggle("hidden", data.source !== "demo");
  fillZoneSelect();
  render();
}

bindEvents();
tickClock();
setInterval(tickClock, 1000);
load();
