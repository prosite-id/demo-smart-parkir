import { createLocation, zoneStatus } from "./model.mjs";
import { SEED_LOCATIONS } from "./seed.mjs";

const summarize = (slots) => {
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
