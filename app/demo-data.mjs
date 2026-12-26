// Data contoh dipakai selama endpoint backend belum tersedia di pratinjau.

export const DEMO_ZONES = [
  { id: "A", name: "Zona A", desc: "Lantai 1 — Mobil Reguler", type: "car", capacity: 12 },
  { id: "B", name: "Zona B", desc: "Lantai 2 — Mobil VIP / Khusus", type: "car", capacity: 8 },
  { id: "C", name: "Zona C", desc: "Area Outdoor — Sepeda Motor", type: "motorcycle", capacity: 16 },
];

const DEMO_PLATES = {
  "A-01": "L 1842 XY", "A-02": "B 2091 KLA", "A-04": "W 1190 DD", "A-05": "L 1554 AB",
  "A-07": "N 1788 GH", "A-09": "L 1992 ZP", "A-11": "S 1304 KL",
  "B-01": "L 1 VIP", "B-02": "B 8899 RFS", "B-03": "L 777 AA", "B-04": "D 1020 VZ",
  "B-05": "L 9001 BB", "B-06": "B 1234 EX", "B-07": "L 8800 CC", "B-08": "W 8080 RR",
  "C-01": "W 5510 NM", "C-02": "L 4421 QK", "C-03": "L 6102 BC", "C-05": "W 3398 TR",
  "C-06": "L 2911 HJ", "C-08": "N 4120 PL", "C-10": "L 5009 XY", "C-12": "W 6721 MK",
  "C-14": "L 3882 DF",
};

export function createDemoStatus() {
  const slots = DEMO_ZONES.flatMap((zone) =>
    Array.from({ length: zone.capacity }, (_, i) => {
      const code = `${zone.id}-${String(i + 1).padStart(2, "0")}`;
      const plate = DEMO_PLATES[code] ?? null;
      return { code, zoneId: zone.id, type: zone.type, occupied: plate !== null, plate };
    }),
  );
  return { zones: DEMO_ZONES, slots };
}
