import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import test from "node:test";

import { handleApi } from "../backend/api.mjs";
import { createLocation, createSlot, SLOT_STATUS, ZONE_STATUS, zoneStatus } from "../backend/model.mjs";
import { createStore } from "../backend/store.mjs";
import { summarizeSlots, summarizeZones } from "../app/status.mjs";

const zone = { id: "A", name: "Zona A", type: "car", capacity: 2 };

test("createLocation membangun zona dan slot dengan status dari data terisi", () => {
  const { location, zones, slots } = createLocation({ id: "x", name: "Lokasi X", zones: [zone], occupied: { "A-02": "L 1 AB" } });
  assert.equal(location.name, "Lokasi X");
  assert.equal(zones[0].locationId, "x");
  assert.deepEqual(slots.map((s) => [s.code, s.status, s.occupied, s.plate]), [
    ["A-01", SLOT_STATUS.AVAILABLE, false, null],
    ["A-02", SLOT_STATUS.OCCUPIED, true, "L 1 AB"],
  ]);
});

test("model menolak data tidak valid", () => {
  assert.throws(() => createLocation({ id: "x", name: "X", zones: [] }), /minimal satu zona/);
  assert.throws(() => createLocation({ id: "x", name: "X", zones: [zone, zone] }), /unik/);
  assert.throws(() => createLocation({ id: "x", name: "X", zones: [{ ...zone, type: "truck" }] }), /Jenis kendaraan/);
  assert.throws(() => createLocation({ id: "x", name: "X", zones: [{ ...zone, capacity: 0 }] }), /Kapasitas/);
  assert.throws(() => createLocation({ id: "x", name: "X", zones: [zone], occupied: { "Z-09": "L 1 AB" } }), /tidak dikenal/);
  assert.throws(() => createLocation({ id: " ", name: "X", zones: [zone] }), /ID lokasi/);
  assert.throws(() => createSlot({ zoneId: "A", number: 1, status: "BROKEN" }), /Status slot/);
  assert.throws(() => createSlot({ zoneId: "A", number: 1, plate: "L 1 AB" }), /tidak boleh memiliki plat/);
});

test("createStore menolak ID lokasi duplikat", () => {
  const def = { id: "x", name: "X", zones: [zone] };
  assert.throws(() => createStore([def, def]), /duplikat/);
});

test("data awal: 3 zona, 36 slot, 24 terisi, kompatibel dengan logika ringkasan frontend", () => {
  const status = createStore().getStatus();
  assert.equal(status.location.name, "ParkTrack Plaza Surabaya");
  assert.deepEqual(status.summary, { total: 36, occupied: 24, available: 12 });
  assert.deepEqual(summarizeSlots(status.slots), { total: 36, occupied: 24, available: 12, occupancyPct: 67 });
  const byId = Object.fromEntries(summarizeZones(status.zones, status.slots).map((s) => [s.zone.id, s]));
  assert.equal(byId.B.badge.text, "Penuh");
  assert.equal(byId.C.available, 7);
});

test("getStatus mengembalikan salinan sehingga penyimpanan tidak bisa diubah dari luar", () => {
  const store = createStore();
  store.getStatus().slots[0].occupied = false;
  assert.equal(store.getStatus().slots[0].occupied, true);
});

test("handleApi: status, daftar lokasi, lokasi tidak ada, rute dan metode salah", () => {
  const store = createStore();
  const ok = handleApi("GET", "/api/parking/status", store);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.slots.length, 36);

  assert.equal(handleApi("GET", "/api/parking/status?locationId=plaza-surabaya", store).status, 200);
  assert.equal(handleApi("GET", "/api/parking/status?locationId=nope", store).status, 404);

  const list = handleApi("GET", "/api/locations", store);
  assert.deepEqual(list.body.locations, [
    { id: "plaza-surabaya", name: "ParkTrack Plaza Surabaya", city: "Surabaya", zoneCount: 3, total: 36, occupied: 24, available: 12 },
  ]);

  assert.equal(handleApi("GET", "/api/lain", store).status, 404);
  assert.equal(handleApi("POST", "/api/parking/status", store).status, 405);
});

test("zoneStatus: penuh, hampir penuh, tersedia", () => {
  assert.equal(zoneStatus(0, 100), ZONE_STATUS.FULL);
  assert.equal(zoneStatus(2, 75), ZONE_STATUS.ALMOST_FULL);
  assert.equal(zoneStatus(5, 74), ZONE_STATUS.AVAILABLE);
});

test("handleApi /api/zones: daftar zona dengan ringkasan dan status, selaras dengan frontend", () => {
  const store = createStore();
  const res = handleApi("GET", "/api/zones", store);
  assert.equal(res.status, 200);
  assert.equal(res.body.location.id, "plaza-surabaya");
  assert.deepEqual(
    res.body.zones.map((z) => [z.id, z.total, z.occupied, z.available, z.occupancyPct, z.status]),
    [
      ["A", 12, 7, 5, 58, "AVAILABLE"],
      ["B", 8, 8, 0, 100, "FULL"],
      ["C", 16, 9, 7, 56, "AVAILABLE"],
    ],
  );
  assert.equal(res.body.zones[0].name, "Zona A");
  assert.equal(res.body.zones[2].type, "motorcycle");

  const status = store.getStatus();
  for (const s of summarizeZones(status.zones, status.slots)) {
    const z = res.body.zones.find((x) => x.id === s.zone.id);
    assert.equal(z.available, s.available);
    assert.equal(z.occupancyPct, s.pct);
  }

  assert.equal(handleApi("GET", "/api/zones?locationId=plaza-surabaya", store).status, 200);
  assert.equal(handleApi("GET", "/api/zones?locationId=nope", store).status, 404);
  assert.equal(handleApi("POST", "/api/zones", store).status, 405);
});

test("zona hampir penuh dilaporkan ALMOST_FULL", () => {
  const store = createStore([
    { id: "x", name: "X", zones: [{ ...zone, capacity: 4 }], occupied: { "A-01": "L 1 AB", "A-02": "L 2 AB", "A-03": "L 3 AB" } },
  ]);
  const [a] = store.listZones("x").zones;
  assert.deepEqual([a.occupancyPct, a.status], [75, ZONE_STATUS.ALMOST_FULL]);
});

async function freePort() {
  const probe = createServer();
  await new Promise((resolve) => probe.listen(0, resolve));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

test("server.mjs menyajikan /api/parking/status yang dibaca frontend", async () => {
  const port = await freePort();
  const child = spawn(process.execPath, ["server.mjs"], { env: { ...process.env, PORT: String(port) }, stdio: "ignore" });
  try {
    const base = `http://127.0.0.1:${port}`;
    let healthy = false;
    for (let i = 0; i < 50 && !healthy; i++) {
      healthy = await fetch(`${base}/healthz`).then((r) => r.ok, () => false);
      if (!healthy) await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(healthy, "server tidak merespons /healthz");

    const { loadParkingStatus } = await import("../app/api.mjs");
    const loaded = await loadParkingStatus((path, init) => fetch(base + path, init));
    assert.equal(loaded.source, "api");
    assert.equal(loaded.zones.length, 3);
    assert.equal(loaded.slots.length, 36);

    assert.equal((await fetch(`${base}/api/parking/status?locationId=nope`)).status, 404);

    const zonesRes = await fetch(`${base}/api/zones`);
    assert.equal(zonesRes.status, 200);
    assert.deepEqual((await zonesRes.json()).zones.map((z) => z.id), ["A", "B", "C"]);
  } finally {
    child.kill();
  }
});
