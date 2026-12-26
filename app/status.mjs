// Logika murni halaman status parkiran (tanpa DOM) agar mudah diuji.

export const STATUS_FILTERS = ["ALL", "AVAILABLE", "OCCUPIED"];

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[ch]);
}

export function summarizeSlots(slots) {
  const total = slots.length;
  const occupied = slots.filter((s) => s.occupied).length;
  return {
    total,
    occupied,
    available: total - occupied,
    occupancyPct: total > 0 ? Math.round((occupied / total) * 100) : 0,
  };
}

export function zoneBadge(available, pct) {
  if (available === 0) return { text: "Penuh", tone: "red" };
  if (pct >= 75) return { text: "Hampir Penuh", tone: "amber" };
  return { text: "Tersedia", tone: "emerald" };
}

export function summarizeZones(zones, slots) {
  return zones.map((zone) => {
    const zoneSlots = slots.filter((s) => s.zoneId === zone.id);
    const { total, occupied, available, occupancyPct } = summarizeSlots(zoneSlots);
    return { zone, total, occupied, available, pct: occupancyPct, badge: zoneBadge(available, occupancyPct) };
  });
}

// Zona terpilih yang hilang dari data terbaru dikembalikan ke "ALL".
export function resolveZoneId(zones, zoneId) {
  return zoneId === "ALL" || zones.some((z) => z.id === zoneId) ? zoneId : "ALL";
}

// Pembaruan berkala tidak boleh menimpa data API dengan data contoh saat backend gagal sesaat.
export function pickStatus(current, loaded) {
  return loaded.source === "demo" && current?.source === "api" ? current : loaded;
}

export function filterSlots(slots, { zoneId = "ALL", status = "ALL", query = "" } = {}) {
  const q = query.trim().toUpperCase();
  return slots.filter((slot) => {
    if (zoneId !== "ALL" && slot.zoneId !== zoneId) return false;
    if (status === "AVAILABLE" && slot.occupied) return false;
    if (status === "OCCUPIED" && !slot.occupied) return false;
    if (!q) return true;
    return slot.code.toUpperCase().includes(q) || (slot.occupied && String(slot.plate ?? "").toUpperCase().includes(q));
  });
}
