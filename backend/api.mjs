// Penangan rute /api/* murni (tanpa http) agar mudah diuji. Mengembalikan { status, body }.
import { createHash, timingSafeEqual } from "node:crypto";

const READ_ROUTES = ["/api/locations", "/api/parking/status", "/api/zones"];
const OCCUPANCY_ROUTE = "/api/occupancy";
export const MAX_UPDATES = 500;

const digest = (value) => createHash("sha256").update(String(value)).digest();
export const isAuthorized = (expected, given) => !expected || (Boolean(given) && timingSafeEqual(digest(expected), digest(given)));

// Penerimaan data keterisian: satu pembaruan `{ slot, status, plate? }` atau batch `{ updates: [...] }`,
// dengan `locationId` opsional (default lokasi pertama).
function receiveOccupancy(rawBody, store) {
  let payload;
  try {
    payload = JSON.parse(rawBody || "");
  } catch {
    return { status: 400, body: { error: "Isi permintaan harus JSON yang valid" } };
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { status: 400, body: { error: "Isi permintaan harus berupa objek JSON" } };
  }
  const updates = Array.isArray(payload.updates) ? payload.updates : "slot" in payload ? [payload] : null;
  if (!updates || updates.length === 0) {
    return { status: 400, body: { error: "Sertakan `updates` (daftar) atau satu pembaruan dengan `slot`" } };
  }
  if (updates.length > MAX_UPDATES) {
    return { status: 400, body: { error: `Maksimal ${MAX_UPDATES} pembaruan per permintaan` } };
  }
  if (payload.locationId != null && typeof payload.locationId !== "string") {
    return { status: 400, body: { error: "locationId harus berupa teks" } };
  }

  const result = store.applyOccupancy(payload.locationId || undefined, updates);
  if (!result) return { status: 404, body: { error: "Lokasi tidak ditemukan" } };
  if (result.errors) return { status: 400, body: { error: "Pembaruan tidak valid", details: result.errors } };
  return { status: 200, body: result };
}

// options: { rawBody } isi permintaan mentah; { apiKey } kunci yang dikonfigurasi (bila ada,
// POST /api/occupancy wajib membawa `authToken`, yaitu kunci yang dikirim klien).
export function handleApi(method, url, store, { rawBody, apiKey, authToken } = {}) {
  const { pathname, searchParams } = new URL(url, "http://localhost");
  const path = pathname.replace(/\/+$/, "");

  if (path === OCCUPANCY_ROUTE) {
    if (method !== "POST") return { status: 405, body: { error: "Metode tidak diizinkan" } };
    if (!isAuthorized(apiKey, authToken)) return { status: 401, body: { error: "Kunci API tidak valid" } };
    return receiveOccupancy(rawBody, store);
  }
  if (!READ_ROUTES.includes(path)) {
    return { status: 404, body: { error: "Endpoint tidak ditemukan" } };
  }
  if (method !== "GET" && method !== "HEAD") {
    return { status: 405, body: { error: "Metode tidak diizinkan" } };
  }

  if (path === "/api/locations") return { status: 200, body: { locations: store.listLocations() } };

  const locationId = searchParams.get("locationId") || undefined;
  const result = path === "/api/zones" ? store.listZones(locationId) : store.getStatus(locationId);
  if (!result) return { status: 404, body: { error: "Lokasi tidak ditemukan" } };
  return { status: 200, body: result };
}
