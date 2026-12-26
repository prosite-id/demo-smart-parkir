# Panduan Frontend

- Jadikan `prototipe/index.html` sebagai acuan antarmuka, alur layar, dan kebutuhan fitur.
- Pastikan `npm ci` dan `npm test` selalu lulus (perbarui `package-lock.json` bila menambah dependensi di `package.json`).
- Pertahankan `server.mjs` (endpoint `/healthz`) atau skrip `npm start` agar pratinjau di `.prosite/preview.json` tetap berjalan.
- Panggil backend dengan jalur relatif, mis. `fetch("/api/orders")`. Jangan menulis alamat server: di pratinjau, `/api/` diteruskan ke backend proyek ini.
