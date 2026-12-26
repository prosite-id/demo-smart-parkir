# demo-smart-parkir

## Nama website: ParkTrack

Nama produk yang dipakai di seluruh antarmuka adalah **ParkTrack** (sistem monitoring & pembayaran parkir).

- `prototipe/index.html` adalah acuan: judul tab "ParkTrack — Sistem Monitoring & Pembayaran Parkir", nama merek di sidebar, dan lokasi demo "ParkTrack Plaza Surabaya".
- `app/index.html` (halaman status parkiran) memakai nama yang sama: judul tab "ParkTrack — Status Parkiran".

Test `tests/smoke.test.mjs` menjaga agar nama ini tetap konsisten di kedua halaman.

## Model data & API

Kode backend ada di `backend/` (penyimpanan dalam memori, data awal di `backend/seed.mjs`). Model: lokasi → zona (bagian parkiran) → slot, dengan status slot `AVAILABLE` / `OCCUPIED` (plat hanya ada pada slot terisi).

- `GET /api/locations` — daftar lokasi beserta jumlah zona dan ringkasan slot.
- `GET /api/parking/status[?locationId=…]` — `{ location, zones, slots, summary }`; tanpa `locationId` dipakai lokasi pertama, lokasi tidak dikenal → 404.
- `GET /api/zones[?locationId=…]` — `{ location, zones }`; tiap zona berisi `id, name, desc, type, capacity, total, occupied, available, occupancyPct, status`. `status`: `FULL` (tak ada slot kosong), `ALMOST_FULL` (terisi ≥ 75%), atau `AVAILABLE`. Lokasi tidak dikenal → 404.

## Menjalankan

- `npm start` menjalankan server (endpoint `/healthz`).
- `npm test` menjalankan test.
