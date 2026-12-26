import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { SEED_LOCATIONS } from "../backend/seed.mjs";
import { createStore } from "../backend/store.mjs";

const prototype = readFileSync(new URL("../prototipe/index.html", import.meta.url), "utf8");

const prototypeZones = [
  ...prototype.matchAll(/\{ id: '(\w+)', name: '([^']+)', desc: '([^']+)', type: '(\w+)', capacity: (\d+) \}/g),
].map(([, id, name, desc, type, capacity]) => ({ id, name, desc, type, capacity: Number(capacity) }));

const prototypeOccupied = Object.fromEntries(
  [...prototype.matchAll(/\{ slot: '([A-Z]-\d+)', plate: '([^']+)', id: 'PK-/g)].map(([, slot, plate]) => [slot, plate]),
);

test("data contoh bagian parkiran sama dengan data demo di prototipe", () => {
  assert.equal(prototypeZones.length, 3);
  const [seed] = SEED_LOCATIONS;
  assert.deepEqual(seed.zones, prototypeZones);
  assert.equal(Object.keys(prototypeOccupied).length, 24);
  assert.deepEqual(seed.occupied, prototypeOccupied);
});

test("data contoh menampilkan bagian parkiran tersedia dan penuh lewat penyimpanan bawaan", () => {
  const { zones } = createStore().listZones();
  assert.deepEqual(
    zones.map((z) => [z.id, z.occupied, z.capacity, z.status]),
    [
      ["A", 7, 12, "AVAILABLE"],
      ["B", 8, 8, "FULL"],
      ["C", 9, 16, "AVAILABLE"],
    ],
  );
});
