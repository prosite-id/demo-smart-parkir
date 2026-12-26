import { createLocation, createSlot, zoneStatus } from "./model.mjs";
import { SEED_LOCATIONS } from "./seed.mjs";

// Selaras dengan prototipe (input plat maxlength 14).
const MAX_PLATE_LENGTH = 14;
const PLATE_PATTERN = new RegExp(`^[A-Za-z0-9 -]{1,${MAX_PLATE_LENGTH}}$`);

const summarize =(slots) => {
  const occupied = slots.filter((s) => s.occupied).length;
  return { total: slots.length, occupied, available: slots.length - occupied };
};

export function createStore(definitions = SEED_LOCATIONS) {
  const locations = new Map();
  for (const definition of definitions) {
    const built = createLocation(definition);
    if (locations.has(built.location.id)) throw new Error(`ID lokasi duplikat: ${built.location.id}`);
    locations.set(built.location.id, built);
  }

  const pick = (locationId) => (locationId ? locations.get(locationId) : locations.values().next().value);

  return {
    listLocations() {
      return [...locations.values()].map(({ location, zones, slots }) => ({
        ...location,
        zoneCount: zones.length,
        ...summarize(slots),
      }));
    },
    // Daftar zona satu lokasi beserta ringkasan slot dan statusnya; null bila lokasi tidak ada.
    listZones(locationId) {
      const built = pick(locationId);
      if (!built) return null;
      return {
        location: { ...built.location },
        zones: built.zones.map((zone) => {
          const { total, occupied, available } = summarize(built.slots.filter((s) => s.zoneId === zone.id));
          const occupancyPct = total > 0 ? Math.round((occupied / total) * 100) : 0;
          return { ...zone, total, occupied, available, occupancyPct, status: zoneStatus(available, occupancyPct) };
        }),
      };
    },
    // Menerapkan pembaruan keterisian slot `{ slot, status, plate? }` secara atomik: bila ada satu
    // yang tidak valid, tidak ada yang diterapkan. Mengembalikan null bila lokasi tidak ada,
    // `{ errors }` bila ada yang tidak valid, atau `{ location, applied, summary }`.
    applyOccupancy(locationId, updates) {
      const built = pick(locationId);
      if (!built) return null;
      const indexByCode = new Map(built.slots.map((s, i) => [s.code, i]));
      const seen = new Set();
      const errors = [];
      const replacements = [];
      updates.forEach((update, i) => {
        const fail = (message) => errors.push({ index: i, error: message });
        if (!update || typeof update !== "object" || Array.isArray(update)) return fail("Pembaruan harus berupa objek");
        const index = indexByCode.get(update.slot);
        if (index === undefined) return fail(`Slot tidak dikenal: ${update.slot}`);
        if (seen.has(update.slot)) return fail(`Slot muncul lebih dari sekali: ${update.slot}`);
        seen.add(update.slot);
        if (update.plate != null && typeof update.plate !== "string") return fail("Plat harus berupa teks");
        const plate = update.plate?.trim() || null;
        if (plate !== null && !PLATE_PATTERN.test(plate)) {
          return fail(`Plat maksimal ${MAX_PLATE_LENGTH} karakter: huruf, angka, spasi, atau tanda hubung`);
        }
        const current = built.slots[index];
        try {
          replacements.push([
            index,
            createSlot({
              locationId: current.locationId,
              zoneId: current.zoneId,
              type: current.type,
              number: Number(current.code.slice(current.zoneId.length + 1)),
              status: update.status,
              plate,
            }),
          ]);
        } catch (err) {
          fail(err.message);
        }
      });
      if (errors.length > 0) return { errors };
      for (const [index, slot] of replacements) built.slots[index] = slot;
      return { location: { ...built.location }, applied: replacements.length, summary: summarize(built.slots) };
    },
    // Mengembalikan null bila lokasi tidak ada; tanpa locationId dipakai lokasi pertama.
    getStatus(locationId) {
      const built = pick(locationId);
      if (!built) return null;
      return {
        location: { ...built.location },
        zones: built.zones.map((z) => ({ ...z })),
        slots: built.slots.map((s) => ({ ...s })),
        summary: summarize(built.slots),
      };
    },
  };
}
