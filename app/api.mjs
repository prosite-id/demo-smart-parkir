import { createDemoStatus } from "./demo-data.mjs";

export const STATUS_ENDPOINT = "/api/parking/status";

// Mengembalikan { zones, slots, source }. Bila backend belum tersedia
// (mis. 503 di pratinjau) dipakai data contoh dengan source "demo".
export async function loadParkingStatus(fetchImpl = globalThis.fetch) {
  try {
    const res = await fetchImpl(STATUS_ENDPOINT, { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data?.zones) || !Array.isArray(data?.slots)) throw new Error("Format respons tidak valid");
    return { zones: data.zones, slots: data.slots, source: "api" };
  } catch {
    return { ...createDemoStatus(), source: "demo" };
  }
}
