import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { handleApi, isAuthorized } from "./backend/api.mjs";
import { createStore } from "./backend/store.mjs";

const store = createStore();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
};

const rootDir = () => ["dist", "app", ".", "prototipe"].find((d) => existsSync(path.join(d, "index.html"))) ?? ".";

const MAX_BODY_BYTES = 256 * 1024;
const API_KEY = process.env.OCCUPANCY_API_KEY || undefined;

if (!API_KEY) console.warn("PERINGATAN: OCCUPANCY_API_KEY kosong; POST /api/occupancy terbuka untuk siapa pun.");

const sendJson = (res, status, body, headers = {}) => {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers });
  res.end(JSON.stringify(body));
};

// Menjawab lalu memutus koneksi tanpa menunggu sisa isi permintaan yang belum dibaca.
const rejectAndClose = (req, res, status, body) => {
  res.once("finish", () => req.destroy());
  sendJson(res, status, body, { connection: "close" });
};

// Membaca isi permintaan sebagai teks; null bila melebihi batas ukuran (berhenti membaca saat itu juga).
const readBody = (req) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    req.on("data", (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        settled = true;
        req.pause();
        resolve(null);
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => !settled && resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });

const bearerOrKey = (req) => req.headers["x-api-key"] || /^Bearer\s+(.+)$/i.exec(req.headers.authorization || "")?.[1];

const handle = async (req, res) => {
  let urlPath;
  try {
    urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
  } catch {
    return sendJson(res, 400, { error: "URL tidak valid" });
  }
  if (urlPath === "/healthz") {
    res.writeHead(200, { "content-type": "text/plain" });
    res.end("ok");
    return;
  }
  if (urlPath === "/api" || urlPath.startsWith("/api/")) {
    const authToken = bearerOrKey(req);
    let rawBody;
    if (req.method === "POST") {
      // Kunci diperiksa dan ukuran dinilai dari Content-Length sebelum isi dibaca.
      if (!isAuthorized(API_KEY, authToken)) return rejectAndClose(req, res, 401, { error: "Kunci API tidak valid" });
      if (Number(req.headers["content-length"]) > MAX_BODY_BYTES) {
        return rejectAndClose(req, res, 413, { error: "Isi permintaan terlalu besar" });
      }
      try {
        rawBody = await readBody(req);
      } catch {
        return; // klien memutus koneksi
      }
      if (rawBody === null) return rejectAndClose(req, res, 413, { error: "Isi permintaan terlalu besar" });
    }
    const { status, body } = handleApi(req.method, req.url || "/", store, { rawBody, apiKey: API_KEY, authToken });
    return sendJson(res, status, body);
  }
  const base = path.resolve(rootDir());
  const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
  let target = path.resolve(base, rel);
  if (!target.startsWith(base + path.sep) && target !== base) {
    res.writeHead(403).end("Forbidden");
    return;
  }
  if (!existsSync(target) || statSync(target).isDirectory()) {
    target = path.join(base, "index.html");
  }
  if (!existsSync(target)) {
    res.writeHead(404).end("Not Found");
    return;
  }
  const ext = path.extname(target).toLowerCase();
  res.writeHead(200, { "content-type": MIME[ext] || "application/octet-stream" });
  res.end(readFileSync(target));
};

// Galat tak terduga tidak boleh menjatuhkan proses: jawab 500 dan tetap melayani permintaan lain.
const server = createServer((req, res) => {
  handle(req, res).catch((err) => {
    console.error("Galat saat menangani permintaan:", err);
    if (res.headersSent) return res.destroy();
    sendJson(res, 500, { error: "Terjadi kesalahan pada server" });
  });
});

server.listen(PORT, HOST, () => console.log(`ParkTrack berjalan di http://${HOST}:${PORT}`));

// Penghentian rapi untuk deployment (SIGTERM dari orkestrator, SIGINT dari terminal).
const SHUTDOWN_GRACE_MS = 5000;
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.once(signal, () => {
    console.log(`${signal} diterima, server berhenti.`);
    setTimeout(() => process.exit(1), SHUTDOWN_GRACE_MS).unref();
    server.close(() => process.exit(0));
    server.closeIdleConnections();
  });
}
