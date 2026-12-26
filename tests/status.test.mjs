import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

import { loadParkingStatus, STATUS_ENDPOINT } from "../app/api.mjs";
import { createDemoStatus } from "../app/demo-data.mjs";
import { startPolling } from "../app/polling.mjs";
import { renderMap, renderSlotCard, renderZoneCard } from "../app/render.mjs";
import { escapeHtml, filterSlots, pickStatus, resolveZoneId, summarizeSlots, summarizeZones, zoneBadge } from "../app/status.mjs";

const { zones, slots } = createDemoStatus();

test("ringkasan total sesuai data contoh (36 slot, 24 terisi)", () => {
  assert.deepEqual(summarizeSlots(slots), { total: 36, occupied: 24, available: 12, occupancyPct: 67 });
  assert.equal(summarizeSlots([]).occupancyPct, 0);
});

test("badge zona: Penuh, Hampir Penuh, Tersedia", () => {
  assert.equal(zoneBadge(0, 100).text, "Penuh");
  assert.equal(zoneBadge(2, 83).text, "Hampir Penuh");
  assert.equal(zoneBadge(5, 40).text, "Tersedia");
  const byId = Object.fromEntries(summarizeZones(zones, slots).map((s) => [s.zone.id, s]));
  assert.equal(byId.A.badge.text, "Tersedia");
  assert.equal(byId.B.badge.text, "Penuh");
  assert.equal(byId.C.available, 7);
});

test("filterSlots memfilter zona, status, dan pencarian plat/kode", () => {
  assert.equal(filterSlots(slots, { zoneId: "B" }).length, 8);
  assert.equal(filterSlots(slots, { zoneId: "B", status: "AVAILABLE" }).length, 0);
  assert.equal(filterSlots(slots, { status: "OCCUPIED" }).length, 24);
  assert.deepEqual(filterSlots(slots, { query: " b 8899 " }).map((s) => s.code), ["B-02"]);
  assert.deepEqual(filterSlots(slots, { query: "a-03" }).map((s) => s.code), ["A-03"]);
});

test("render meng-escape data dari server", () => {
  assert.equal(escapeHtml(`<b>"x"&'`), "&lt;b&gt;&quot;x&quot;&amp;&#39;");
  const html = renderSlotCard({ code: "A-01", type: "car", occupied: true, plate: "<img src=x onerror=alert(1)>" });
  assert.ok(!html.includes("<img"));
  assert.ok(html.includes("Terisi"));
  assert.ok(renderSlotCard({ code: "A-03", type: "car", occupied: false }).includes("KOSONG"));
});

test("renderZoneCard menandai zona terpilih dan renderMap menangani hasil kosong", () => {
  const summary = summarizeZones(zones, slots)[1];
  assert.ok(renderZoneCard(summary, true).includes('aria-pressed="true"'));
  assert.ok(renderZoneCard(summary, false).includes("Penuh"));
  assert.ok(renderMap(zones, slots).includes("Zona A"));
  assert.ok(renderMap(zones, []).includes("Tidak ada slot parkir"));
});

test("loadParkingStatus memakai API bila valid, data contoh bila gagal", async () => {
  const payload = { zones: [zones[0]], slots: slots.slice(0, 3) };
  let url;
  const ok = await loadParkingStatus(async (u) => {
    url = u;
    return { ok: true, json: async () => payload };
  });
  assert.equal(url, STATUS_ENDPOINT);
  assert.equal(ok.source, "api");
  assert.equal(ok.slots.length, 3);

  const down = await loadParkingStatus(async () => ({ ok: false, status: 503, json: async () => ({}) }));
  assert.equal(down.source, "demo");
  assert.equal(down.slots.length, 36);

  const invalid = await loadParkingStatus(async () => ({ ok: true, json: async () => ({}) }));
  assert.equal(invalid.source, "demo");

  const offline = await loadParkingStatus(async () => {
    throw new Error("network");
  });
  assert.equal(offline.source, "demo");
});

test("resolveZoneId mengembalikan ALL bila zona terpilih hilang dari data", () => {
  assert.equal(resolveZoneId(zones, "B"), "B");
  assert.equal(resolveZoneId(zones, "ALL"), "ALL");
  assert.equal(resolveZoneId(zones, "Z"), "ALL");
  assert.equal(resolveZoneId([], "A"), "ALL");
});

test("pickStatus tidak menimpa data API dengan data contoh saat pembaruan gagal", () => {
  const api = { zones, slots, source: "api" };
  const demo = { ...createDemoStatus(), source: "demo" };
  const fresh = { zones, slots: slots.slice(0, 2), source: "api" };
  assert.equal(pickStatus(api, demo), api);
  assert.equal(pickStatus(api, fresh), fresh);
  assert.equal(pickStatus(null, demo), demo);
  assert.equal(pickStatus(demo, demo), demo);
});

test("startPolling memanggil load berkala, melewati tab tersembunyi, dan menyegarkan saat tab terlihat", () => {
  const doc = Object.assign(new EventTarget(), { hidden: false });
  let tick;
  let cleared = false;
  let calls = 0;
  const stop = startPolling(() => calls++, {
    intervalMs: 30000,
    doc,
    setTimer: (fn, ms) => {
      assert.equal(ms, 30000);
      tick = fn;
      return 7;
    },
    clearTimer: (id) => {
      assert.equal(id, 7);
      cleared = true;
    },
  });
  tick();
  assert.equal(calls, 1);

  doc.hidden = true;
  tick();
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(calls, 1);

  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(calls, 2);

  stop();
  assert.ok(cleared);
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(calls, 2);
});

test("main.mjs memasang polling dengan startPolling", () => {
  assert.match(readFileSync("app/main.mjs", "utf8"), /startPolling\(load, \{ intervalMs: REFRESH_MS \}\)/);
});

test("halaman terpasang: index.html memuat main.mjs dan elemen yang dipakainya", () => {
  assert.ok(existsSync("app/index.html"));
  const html = readFileSync("app/index.html", "utf8");
  const main = readFileSync("app/main.mjs", "utf8");
  assert.ok(html.includes('src="./main.mjs"'));
  for (const [, id] of main.matchAll(/\$\("([\w-]+)"\)/g)) {
    assert.ok(html.includes(`id="${id}"`), `elemen #${id} tidak ada di index.html`);
  }
});
