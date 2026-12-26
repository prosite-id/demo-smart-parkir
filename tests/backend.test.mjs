import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { request as httpRequest } from "node:http";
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

const post = (store, payload, options = {}) =>
  handleApi("POST", "/api/occupancy", store, { rawBody: typeof payload === "string" ? payload : JSON.stringify(payload), ...options });

test("POST /api/occupancy: satu pembaruan dan batch mengubah status serta ringkasan", () => {
  const store = createStore();
  const one = post(store, { slot: "A-12", status: "OCCUPIED", plate: " L 9 ZZ " });
  assert.equal(one.status, 200);
  assert.deepEqual([one.body.applied, one.body.summary], [1, { total: 36, occupied: 25, available: 11 }]);
  const slot = (code) => store.getStatus().slots.find((s) => s.code === code);
  assert.deepEqual([slot("A-12").occupied, slot("A-12").plate], [true, "L 9 ZZ"]);

  const batch = post(store, {
    locationId: "plaza-surabaya",
    updates: [{ slot: "A-12", status: "AVAILABLE" }, { slot: "B-01", status: "AVAILABLE" }],
  });
  assert.equal(batch.status, 200);
  assert.equal(batch.body.summary.occupied, 23);
  assert.deepEqual([slot("A-12").plate, slot("A-12").status], [null, "AVAILABLE"]);
  const b = store.listZones().zones.find((z) => z.id === "B");
  assert.deepEqual([b.available, b.status], [1, "ALMOST_FULL"]);
});

test("POST /api/occupancy: batch tidak valid ditolak seluruhnya", () => {
  const store = createStore();
  const before = store.getStatus().summary;
  const res = post(store, {
    updates: [
      { slot: "A-12", status: "OCCUPIED" },
      { slot: "Z-99", status: "OCCUPIED" },
      { slot: "A-01", status: "BROKEN" },
      { slot: "A-01", status: "AVAILABLE" },
      { slot: "A-02", status: "AVAILABLE", plate: "L 1 AB" },
      { slot: "A-03", status: "OCCUPIED", plate: 42 },
      "x",
    ],
  });
  assert.equal(res.status, 400);
  assert.deepEqual(res.body.details.map((d) => d.index), [1, 2, 3, 4, 5, 6]);
  assert.match(res.body.details[0].error, /tidak dikenal/);
  assert.deepEqual(store.getStatus().summary, before);
});

test("POST /api/occupancy: plat dibatasi 14 karakter dan hanya huruf, angka, spasi, tanda hubung", () => {
  const store = createStore();
  const plateOf = (plate) => post(store, { slot: "A-12", status: "OCCUPIED", plate });
  assert.equal(plateOf("L 1234 AB").status, 200);
  assert.equal(plateOf("AB-1234 CD 5678").status, 400); // 15 karakter
  assert.equal(plateOf("A".repeat(14)).status, 200);
  assert.equal(plateOf("A".repeat(200_000)).status, 400);
  assert.equal(plateOf("<script>x</script>").status, 400);
  assert.equal(plateOf("L 1\n2").status, 400);
  const rejected = plateOf("L 1; DROP");
  assert.equal(rejected.status, 400);
  assert.match(rejected.body.details[0].error, /maksimal 14 karakter/);
  assert.equal(store.getStatus().slots.find((s) => s.code === "A-12").plate, "A".repeat(14));
});

test("POST /api/occupancy: validasi isi permintaan, lokasi, dan metode", () => {
  const store = createStore();
  assert.equal(post(store, "bukan json").status, 400);
  assert.equal(post(store, "[]").status, 400);
  assert.equal(post(store, {}).status, 400);
  assert.equal(post(store, { updates: [] }).status, 400);
  assert.equal(post(store, { locationId: 5, slot: "A-01", status: "AVAILABLE" }).status, 400);
  assert.equal(post(store, { updates: Array(501).fill({ slot: "A-01", status: "AVAILABLE" }) }).status, 400);
  assert.equal(post(store, { locationId: "nope", slot: "A-01", status: "AVAILABLE" }).status, 404);
  assert.equal(handleApi("GET", "/api/occupancy", store).status, 405);
});

test("POST /api/occupancy: kunci API wajib bila dikonfigurasi", () => {
  const store = createStore();
  const body = { slot: "A-12", status: "OCCUPIED" };
  assert.equal(post(store, body, { apiKey: "rahasia" }).status, 401);
  assert.equal(post(store, body, { apiKey: "rahasia", authToken: "salah" }).status, 401);
  assert.equal(post(store, body, { apiKey: "rahasia", authToken: "rahasia" }).status, 200);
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

test("server.mjs menerima POST /api/occupancy, terlihat di status, dan menegakkan kunci API & batas ukuran", async () => {
  const port = await freePort();
  const child = spawn(process.execPath, ["server.mjs"], {
    env: { ...process.env, PORT: String(port), OCCUPANCY_API_KEY: "rahasia" },
    stdio: "ignore",
  });
  try {
    const base = `http://127.0.0.1:${port}`;
    let healthy = false;
    for (let i = 0; i < 50 && !healthy; i++) {
      healthy = await fetch(`${base}/healthz`).then((r) => r.ok, () => false);
      if (!healthy) await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(healthy, "server tidak merespons /healthz");

    const send = (body, headers = {}) =>
      fetch(`${base}/api/occupancy`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body });
    const update = JSON.stringify({ slot: "A-12", status: "OCCUPIED", plate: "L 9 ZZ" });

    assert.equal((await send(update)).status, 401);
    const ok = await send(update, { authorization: "Bearer rahasia" });
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).summary.occupied, 25);
    assert.equal((await send(update, { "x-api-key": "rahasia" })).status, 200);
    assert.equal((await send("{rusak", { "x-api-key": "rahasia" })).status, 400);
    assert.equal((await send(" ".repeat(300 * 1024), { "x-api-key": "rahasia" })).status, 413);
    // Tanpa kunci, isi besar ditolak 401 sebelum dibaca.
    assert.equal((await send(" ".repeat(300 * 1024))).status, 401);
    // Aliran chunked tanpa Content-Length: dijawab 413 begitu melewati batas, tanpa menunggu aliran selesai.
    const chunkedStatus = await new Promise((resolve) => {
      const req = httpRequest(`${base}/api/occupancy`, { method: "POST", headers: { "x-api-key": "rahasia" } }, (res) => {
        res.resume();
        resolve(res.statusCode);
        req.destroy();
      });
      req.on("error", () => {});
      const chunk = Buffer.alloc(64 * 1024, 32);
      for (let i = 0; i < 8; i++) req.write(chunk); // 512 KB, aliran sengaja tidak di-end()
    });
    assert.equal(chunkedStatus, 413);
    // Server tetap sehat setelah memutus koneksi yang melebihi batas.
    assert.equal((await fetch(`${base}/healthz`)).status, 200);

    const status = await (await fetch(`${base}/api/parking/status`)).json();
    assert.equal(status.summary.occupied, 25);
    assert.equal(status.slots.find((s) => s.code === "A-12").plate, "L 9 ZZ");
  } finally {
    child.kill();
  }
});
