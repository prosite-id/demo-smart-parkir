import { createLocation } from "./model.mjs";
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

  return {
    listLocations() {
      return [...locations.values()].map(({ location, zones, slots }) => ({
        ...location,
        zoneCount: zones.length,
        ...summarize(slots),
      }));
    },
    // Mengembalikan null bila lokasi tidak ada; tanpa locationId dipakai lokasi pertama.
    getStatus(locationId) {
      const built = locationId ? locations.get(locationId) : locations.values().next().value;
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
