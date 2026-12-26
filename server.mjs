import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { handleApi } from "./backend/api.mjs";
import { createStore } from "./backend/store.mjs";

const store = createStore();
const PORT = Number(process.env.PORT) || 3000;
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

const sendJson = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
};

// Membaca isi permintaan sebagai teks; null bila melebihi batas ukuran.
const readBody = (req) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size <= MAX_BODY_BYTES) chunks.push(chunk);
    });
    req.on("end", () => resolve(size > MAX_BODY_BYTES ? null : Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });

const bearerOrKey = (req) => req.headers["x-api-key"] || /^Bearer\s+(.+)$/i.exec(req.headers.authorization || "")?.[1];

createServer(async (req, res) => {
  const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
  if (urlPath === "/healthz") {
    res.writeHead(200, { "content-type": "text/plain" });
    res.end("ok");
    return;
  }
  if (urlPath === "/api" || urlPath.startsWith("/api/")) {
    let rawBody;
    if (req.method === "POST") {
      rawBody = await readBody(req).catch(() => null);
      if (rawBody === null) return sendJson(res, 413, { error: "Isi permintaan terlalu besar" });
    }
    const { status, body } = handleApi(req.method, req.url || "/", store, {
      rawBody,
      apiKey: API_KEY,
      authToken: bearerOrKey(req),
    });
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
}).listen(PORT, "0.0.0.0");
