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

- `POST /api/occupancy` — penerimaan data keterisian generik (sensor, gerbang, sistem lain). Isi JSON: satu pembaruan `{ "slot": "A-01", "status": "OCCUPIED", "plate": "L 1 AB" }` atau batch `{ "locationId": "…", "updates": [ … ] }` (maks. 500; `locationId` opsional, default lokasi pertama). `status` adalah `AVAILABLE` / `OCCUPIED`; `plate` opsional dan hanya untuk slot terisi (maks. 14 karakter: huruf, angka, spasi, tanda hubung). Batch bersifat atomik: bila ada satu yang tidak valid, tidak ada yang diterapkan (400 dengan `details` per indeks). Respons 200: `{ location, applied, summary }`. Lokasi tidak dikenal → 404, isi > 256 KB → 413, metode selain POST → 405. Perubahan langsung terlihat di `GET /api/parking/status` dan `GET /api/zones`.
  Bila variabel environment `OCCUPANCY_API_KEY` diisi (lihat `.env.example`), permintaan wajib membawa kunci itu lewat header `x-api-key` atau `Authorization: Bearer …`, kalau tidak → 401; kunci diperiksa sebelum isi dibaca, dan isi yang melewati 256 KB (lewat `Content-Length` maupun aliran) langsung dijawab 413 lalu koneksi diputus. Server mencetak peringatan saat dijalankan tanpa kunci. Nama variabelnya persis `OCCUPANCY_API_KEY`. Batasan: kunci bersifat global (satu kunci bisa menulis ke lokasi mana pun lewat `locationId`) karena repo belum punya konsep tenant. Data disimpan dalam memori sehingga kembali ke data awal saat server dimulai ulang.

## Menjalankan

- `npm start` menjalankan server (endpoint `/healthz`).
- `npm test` menjalankan test.

## Deployment

Server (`server.mjs`) tidak punya dependensi selain Node.js: jalankan `npm ci` lalu `npm start`. Variabel environment (nama saja, lihat `.env.example`): `PORT` (default 3000), `HOST` (default `0.0.0.0`), `OCCUPANCY_API_KEY`.

- Pemeriksaan kesehatan: `GET /healthz` → 200 `ok` (dipakai `.prosite/preview.json`).
- Server menyajikan halaman dari `dist/`, `app/`, atau `prototipe/` (yang pertama berisi `index.html`) dan meneruskan `/api/*` ke backend yang sama.
- URL berkode persen yang rusak dijawab 400 dan galat tak terduga dijawab 500, tanpa menjatuhkan proses.
- `SIGTERM`/`SIGINT` menghentikan server dengan rapi (kode keluar 0; paksa keluar dengan kode 1 setelah 5 detik bila ada koneksi yang menggantung).
- Data keterisian disimpan dalam memori, jadi kembali ke data awal saat server dimulai ulang.
