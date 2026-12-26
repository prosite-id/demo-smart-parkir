# demo-smart-parkir

## Nama website: ParkTrack

Nama produk yang dipakai di seluruh antarmuka adalah **ParkTrack** (sistem monitoring & pembayaran parkir).

- `prototipe/index.html` adalah acuan: judul tab "ParkTrack — Sistem Monitoring & Pembayaran Parkir", nama merek di sidebar, dan lokasi demo "ParkTrack Plaza Surabaya".
- `app/index.html` (halaman status parkiran) memakai nama yang sama: judul tab "ParkTrack — Status Parkiran".

Test `tests/smoke.test.mjs` menjaga agar nama ini tetap konsisten di kedua halaman.

## Menjalankan

- `npm start` menjalankan server (endpoint `/healthz`).
- `npm test` menjalankan test.
