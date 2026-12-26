// Pengujian fungsional prototipe: server.mjs asli dijalankan, lalu app/main.mjs dimuat apa adanya
// di atas DOM tiruan yang elemennya diambil dari app/index.html, dan digerakkan seperti pengguna.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import test, { after, before } from "node:test";

const html = readFileSync("app/index.html", "utf8");

class FakeElement {
  constructor(id = "") {
    this.id = id;
    this.dataset = {};
    this.className = "";
    this._text = "";
    this.innerHTML = "";
    this.value = "";
    this.options = [];
    this.attrs = {};
    this.listeners = {};
    this.classes = new Set(html.match(new RegExp(`id="${id}"[^>]*class="([^"]*)"`))?.[1].split(/\s+/) ?? []);
    this.classList = {
      add: (c) => this.classes.add(c),
      remove: (c) => this.classes.delete(c),
      toggle: (c, force) => (force ?? !this.classes.has(c) ? this.classes.add(c) : this.classes.delete(c)),
      contains: (c) => this.classes.has(c),
    };
  }
  // Seperti DOM asli, nilai textContent selalu menjadi teks.
  get textContent() {
    return this._text;
  }
  set textContent(value) {
    this._text = String(value);
  }
  addEventListener(type, fn) {
    (this.listeners[type] ??= []).push(fn);
  }
  setAttribute(name, value) {
    this.attrs[name] = value;
  }
  replaceChildren(...options) {
    this.options = options;
    this.value = options[0]?.value ?? "";
  }
  // Kartu zona hasil innerHTML: dicari dari markup, sehingga klik menguji markup sungguhan.
  querySelector(selector) {
    const zone = /\[data-zone="(.+)"\]/.exec(selector)?.[1];
    return zone && this.innerHTML.includes(`data-zone="${zone}"`) ? { focus() {} } : null;
  }
  dispatch(type, extra = {}) {
    const event = { target: this, ...extra };
    for (const fn of this.listeners[type] ?? []) fn(event);
  }
}

class FakeOption {
  constructor(text, value) {
    Object.assign(this, { text, value });
  }
}

const ids = [...html.matchAll(/\sid="([\w-]+)"/g)].map((m) => m[1]);
const els = Object.fromEntries(ids.map((id) => [id, new FakeElement(id)]));
const statusButtons = [...html.matchAll(/data-status="(\w+)"/g)].map(([, status]) => Object.assign(new FakeElement(), { dataset: { status } }));
const doc = Object.assign(new EventTarget(), {
  hidden: false,
  activeElement: null,
  getElementById: (id) => els[id] ?? null,
  querySelectorAll: (selector) => (selector === ".status-filter-btn" ? statusButtons : []),
});

let base;
let child;
let failNext = false;
let fetchCalls = 0;
const timers = [];

const freePort = async () => {
  const probe = createServer();
  await new Promise((resolve) => probe.listen(0, resolve));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return port;
};

// Menunggu pemuatan data yang sedang berjalan selesai dan DOM diperbarui.
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
const refresh = async () => {
  timers.find((t) => t.ms === 30000).fn();
  await settle();
};

const clickStatus = (status) => els["status-filter-group"].dispatch("click", { target: { closest: () => ({ dataset: { status } }) } });
const clickZone = (zone) => els["zone-summary-grid"].dispatch("click", { target: { closest: () => ({ dataset: { zone } }) } });
const search = (value) => els["search-slot"].dispatch("input", { target: { value } });
const count = () => Number(/Menampilkan (\d+) slot/.exec(els["slot-count-label"].textContent)[1]);
const stats = () => ["stat-total", "stat-available", "stat-occupied", "stat-occupancy"].map((id) => els[id].textContent);
const zoneCardHtml = (zone) => new RegExp(`<button[^>]*data-zone="${zone}"[\\s\\S]*?</button>`).exec(els["zone-summary-grid"].innerHTML)[0];

before(async () => {
  const port = await freePort();
  child = spawn(process.execPath, ["server.mjs"], { env: { ...process.env, PORT: String(port), OCCUPANCY_API_KEY: "" }, stdio: "ignore" });
  base = `http://127.0.0.1:${port}`;
  let healthy = false;
  for (let i = 0; i < 50 && !healthy; i++) {
    healthy = await fetch(`${base}/healthz`).then((r) => r.ok, () => false);
    if (!healthy) await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(healthy, "server tidak merespons /healthz");

  // Lingkungan peramban: jalur relatif /api/... diarahkan ke server uji, seperti di pratinjau.
  const realFetch = globalThis.fetch;
  globalThis.fetch = (url, options) => {
    fetchCalls++;
    if (failNext) {
      failNext = false;
      return Promise.resolve({ ok: false, status: 503, json: async () => ({}) });
    }
    return realFetch(String(url).startsWith("/") ? base + url : url, options);
  };
  globalThis.realFetch = realFetch;
  Object.assign(globalThis, { document: doc, Option: FakeOption, CSS: { escape: String } });
  globalThis.setInterval = (fn, ms) => timers.push({ fn, ms });
  globalThis.clearInterval = () => {};

  await import("../app/main.mjs");
  await settle();
});

after(() => child?.kill());

test("muat awal: ringkasan, kartu zona, pilihan zona, dan peta dari backend sungguhan", () => {
  assert.deepEqual(stats(), ["36", "12", "24", "67%"]);
  assert.equal(els["zone-count"].textContent, "3 Zona Aktif");
  assert.equal(count(), 36);
  assert.ok(els["demo-banner"].classes.has("hidden"), "spanduk data contoh tidak tampil saat API hidup");
  assert.ok(els["load-state"].classes.has("hidden"));
  assert.match(els["last-updated"].textContent, /^Diperbarui \d{2}[.:]\d{2}[.:]\d{2} WIB$/);
  assert.deepEqual(els["filter-zone"].options.map((o) => o.value), ["ALL", "A", "B", "C"]);
  assert.match(zoneCardHtml("A"), /Tersedia/);
  assert.match(zoneCardHtml("B"), /Penuh/);
  assert.match(els["parking-map-container"].innerHTML, /L 1842 XY/);
});

test("jam berjalan menampilkan format WIB", () => {
  assert.match(els["live-clock"].textContent, /WIB$/);
  assert.ok(timers.some((t) => t.ms === 1000));
});

test("filter status Kosong/Terisi/Semua memperbarui jumlah slot dan tombol aktif", () => {
  clickStatus("OCCUPIED");
  assert.equal(count(), 24);
  assert.deepEqual(statusButtons.map((b) => b.attrs["aria-pressed"]), ["false", "false", "true"]);
  clickStatus("AVAILABLE");
  assert.equal(count(), 12);
  assert.doesNotMatch(els["parking-map-container"].innerHTML, /L 1842 XY/);
  clickStatus("ALL");
  assert.equal(count(), 36);
  assert.deepEqual(statusButtons.map((b) => b.attrs["aria-pressed"]), ["true", "false", "false"]);
});

test("pencarian plat/kode slot, termasuk hasil kosong", () => {
  search("b 8899");
  assert.equal(count(), 1);
  assert.match(els["parking-map-container"].innerHTML, /B-02/);
  search("a-03");
  assert.equal(count(), 1);
  search("tidak-ada");
  assert.equal(count(), 0);
  assert.match(els["parking-map-container"].innerHTML, /Tidak ada slot parkir/);
  search("");
  assert.equal(count(), 36);
});

test("kartu zona dan dropdown zona memfilter peta dan saling sinkron", () => {
  clickZone("B");
  assert.equal(els["filter-zone"].value, "B");
  assert.equal(count(), 8);
  assert.match(zoneCardHtml("B"), /aria-pressed="true"/);
  assert.doesNotMatch(els["parking-map-container"].innerHTML, /Zona A —/);
  clickZone("B");
  assert.equal(els["filter-zone"].value, "ALL");
  assert.equal(count(), 36);

  els["filter-zone"].value = "C";
  els["filter-zone"].dispatch("change", { target: els["filter-zone"] });
  assert.equal(count(), 16);
  assert.match(zoneCardHtml("C"), /aria-pressed="true"/);
  clickStatus("AVAILABLE");
  assert.equal(count(), 7);
  clickStatus("ALL");
  els["filter-zone"].value = "ALL";
  els["filter-zone"].dispatch("change", { target: els["filter-zone"] });
  assert.equal(count(), 36);
});

test("pembaruan berkala menampilkan perubahan dari POST /api/occupancy dan mempertahankan filter", async () => {
  clickZone("B");
  const res = await globalThis.realFetch(`${base}/api/occupancy`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ slot: "B-01", status: "AVAILABLE" }),
  });
  assert.equal(res.status, 200);
  await refresh();
  assert.deepEqual(stats(), ["36", "13", "23", "64%"]);
  assert.equal(els["filter-zone"].value, "B", "zona terpilih dipertahankan");
  assert.equal(count(), 8);
  assert.match(zoneCardHtml("B"), /Hampir Penuh/);
  assert.match(els["parking-map-container"].innerHTML, /KOSONG/);
  clickZone("B");
});

test("backend gagal sesaat: data terakhir tetap tampil dengan pesan, lalu pulih", async () => {
  failNext = true;
  await refresh();
  assert.deepEqual(stats(), ["36", "13", "23", "64%"]);
  assert.match(els["last-updated"].textContent, /^Gagal memperbarui — menampilkan data terakhir \(/);
  assert.ok(els["demo-banner"].classes.has("hidden"), "data API tidak diganti data contoh");

  await refresh();
  assert.match(els["last-updated"].textContent, /^Diperbarui /);
});

test("tab tersembunyi tidak memicu pemuatan; saat terlihat lagi data dimuat", async () => {
  doc.hidden = true;
  const before = fetchCalls;
  timers.find((t) => t.ms === 30000).fn();
  await settle();
  assert.equal(fetchCalls, before);

  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  await settle();
  assert.equal(fetchCalls, before + 1);
});
