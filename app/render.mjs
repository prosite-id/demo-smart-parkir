// Pembuat markup halaman status parkiran. Semua nilai dari data di-escape.
import { escapeHtml } from "./status.mjs";

const TONES = {
  emerald: { badge: "bg-emerald-50 text-[#059669] border-emerald-200", bar: "bg-[#059669]" },
  amber: { badge: "bg-amber-50 text-[#D97706] border-amber-200", bar: "bg-[#D97706]" },
  red: { badge: "bg-red-50 text-[#DC2626] border-red-200", bar: "bg-[#DC2626]" },
};

export function vehicleIcon(type, className = "w-4 h-4") {
  const attrs = `class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"`;
  if (type === "car") {
    return `<svg ${attrs}><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"></path><circle cx="7" cy="17" r="2"></circle><circle cx="17" cy="17" r="2"></circle></svg>`;
  }
  return `<svg ${attrs}><circle cx="5.5" cy="17.5" r="3.5"></circle><circle cx="18.5" cy="17.5" r="3.5"></circle><path d="M15 6h2l2 5h-5l-3-5H8"></path><path d="M9 17.5 12 11h4"></path></svg>`;
}

export function renderZoneCard({ zone, total, available, pct, badge }, selected) {
  const tone = TONES[badge.tone];
  const border = selected ? "border-[#2563EB] ring-1 ring-[#2563EB]" : "border-gray-200 hover:border-gray-300";
  return `
    <button type="button" data-zone="${escapeHtml(zone.id)}" aria-pressed="${selected}" class="zone-card text-left bg-white rounded-xl border ${border} p-4 transition-colors">
      <div class="flex items-start justify-between gap-2 mb-3">
        <div>
          <div class="flex items-center gap-2">
            <span class="font-bold text-sm text-[#111827]">${escapeHtml(zone.name)}</span>
            <span class="text-gray-400">${vehicleIcon(zone.type)}</span>
          </div>
          <p class="text-xs text-gray-500 mt-0.5">${escapeHtml(zone.desc)}</p>
        </div>
        <span class="px-2.5 py-0.5 rounded-full border text-[11px] font-bold shrink-0 ${tone.badge}">${badge.text}</span>
      </div>
      <div class="w-full h-2 rounded-full bg-[#F3F4F6] overflow-hidden mb-2">
        <div class="h-full rounded-full ${tone.bar}" style="width: ${pct}%"></div>
      </div>
      <div class="flex items-center justify-between text-xs">
        <span class="text-gray-600 font-medium">Kosong: <strong class="font-mono text-[#111827]">${available}</strong> / ${total}</span>
        <span class="font-mono font-bold text-gray-700">${pct}%</span>
      </div>
    </button>`;
}

export function renderSlotCard(slot) {
  const code = escapeHtml(slot.code);
  if (slot.occupied) {
    return `
      <div class="p-3 rounded-xl border border-red-200 bg-red-50 flex flex-col justify-between min-h-[88px]">
        <div class="flex items-center justify-between w-full">
          <span class="font-mono text-xs font-bold text-[#DC2626]">${code}</span>
          <span class="text-[#DC2626]">${vehicleIcon(slot.type)}</span>
        </div>
        <div class="mt-2">
          <span class="inline-block px-1.5 py-0.5 rounded bg-[#DC2626] text-white font-mono text-[11px] font-bold tracking-wide truncate max-w-full">${escapeHtml(slot.plate || "—")}</span>
          <p class="text-[10px] text-red-700 font-medium mt-1">Terisi</p>
        </div>
      </div>`;
  }
  return `
    <div class="p-3 rounded-xl border border-emerald-200 bg-emerald-50 flex flex-col justify-between min-h-[88px]">
      <div class="flex items-center justify-between w-full">
        <span class="font-mono text-xs font-bold text-[#059669]">${code}</span>
        <span class="text-[#059669]">${vehicleIcon(slot.type)}</span>
      </div>
      <div class="mt-2">
        <span class="inline-block px-1.5 py-0.5 rounded bg-[#059669] text-white text-[10px] font-bold">KOSONG</span>
        <p class="text-[10px] text-emerald-700 font-medium mt-1">Siap digunakan</p>
      </div>
    </div>`;
}

export function renderMap(zones, slots) {
  const sections = zones
    .map((zone) => {
      const zoneSlots = slots.filter((s) => s.zoneId === zone.id);
      if (zoneSlots.length === 0) return "";
      return `
        <div>
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-xs font-bold uppercase tracking-wider text-gray-700">${escapeHtml(zone.name)} — ${escapeHtml(zone.desc)}</h3>
            <span class="font-mono text-xs text-gray-500">${zoneSlots.length} slot</span>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">${zoneSlots.map(renderSlotCard).join("")}</div>
        </div>`;
    })
    .join("");
  return sections || `<div class="py-10 text-center text-sm text-gray-500">Tidak ada slot parkir yang sesuai dengan filter atau pencarian.</div>`;
}
