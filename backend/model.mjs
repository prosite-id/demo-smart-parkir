// Model data lokasi, bagian parkiran (zona), dan slot beserta statusnya.

export const SLOT_STATUS = Object.freeze({ AVAILABLE: "AVAILABLE", OCCUPIED: "OCCUPIED" });
export const VEHICLE_TYPES = Object.freeze(["car", "motorcycle"]);

// Status bagian parkiran: penuh bila tak ada slot kosong, hampir penuh bila terisi >= 75%.
export const ZONE_STATUS = Object.freeze({ AVAILABLE: "AVAILABLE", ALMOST_FULL: "ALMOST_FULL", FULL: "FULL" });

export function zoneStatus(available, occupancyPct) {
  if (available === 0) return ZONE_STATUS.FULL;
  if (occupancyPct >= 75) return ZONE_STATUS.ALMOST_FULL;
  return ZONE_STATUS.AVAILABLE;
}

const requireText =(value, label) => {
  if (typeof value !== "string" || value.trim() === "") throw new Error(`${label} wajib diisi`);
  return value.trim();
};

export function createSlot({ locationId, zoneId, type, number, status = SLOT_STATUS.AVAILABLE, plate = null }) {
  if (!Object.values(SLOT_STATUS).includes(status)) throw new Error(`Status slot tidak valid: ${status}`);
  if (!Number.isInteger(number) || number < 1) throw new Error("Nomor slot harus bilangan bulat positif");
  const occupied = status === SLOT_STATUS.OCCUPIED;
  if (!occupied && plate) throw new Error("Slot kosong tidak boleh memiliki plat");
  return {
    code: `${zoneId}-${String(number).padStart(2, "0")}`,
    locationId,
    zoneId,
    type,
    status,
    occupied,
    plate: occupied ? plate : null,
  };
}

export function createZone({ locationId, id, name, desc = "", type, capacity }) {
  if (!VEHICLE_TYPES.includes(type)) throw new Error(`Jenis kendaraan zona tidak valid: ${type}`);
  if (!Number.isInteger(capacity) || capacity < 1) throw new Error("Kapasitas zona harus bilangan bulat positif");
  return { id: requireText(id, "ID zona"), locationId, name: requireText(name, "Nama zona"), desc, type, capacity };
}

// `occupied` memetakan kode slot ke plat kendaraan yang sedang parkir.
export function createLocation({ id, name, city = "", zones, occupied = {} }) {
  const locationId = requireText(id, "ID lokasi");
  if (!Array.isArray(zones) || zones.length === 0) throw new Error("Lokasi harus memiliki minimal satu zona");

  const builtZones = zones.map((zone) => createZone({ ...zone, locationId }));
  if (new Set(builtZones.map((z) => z.id)).size !== builtZones.length) throw new Error("ID zona harus unik dalam satu lokasi");

  const slots = builtZones.flatMap((zone) =>
    Array.from({ length: zone.capacity }, (_, i) => {
      const number = i + 1;
      const code = `${zone.id}-${String(number).padStart(2, "0")}`;
      const plate = occupied[code];
      return createSlot({
        locationId,
        zoneId: zone.id,
        type: zone.type,
        number,
        status: plate ? SLOT_STATUS.OCCUPIED : SLOT_STATUS.AVAILABLE,
        plate: plate ?? null,
      });
    }),
  );
  const known = new Set(slots.map((s) => s.code));
  for (const code of Object.keys(occupied)) {
    if (!known.has(code)) throw new Error(`Slot terisi tidak dikenal: ${code}`);
  }

  return { location: { id: locationId, name: requireText(name, "Nama lokasi"), city }, zones: builtZones, slots };
}
