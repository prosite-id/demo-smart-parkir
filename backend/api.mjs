// Penangan rute /api/* murni (tanpa http) agar mudah diuji. Mengembalikan { status, body }.

const ROUTES = ["/api/locations", "/api/parking/status", "/api/zones"];

export function handleApi(method, url, store) {
  const { pathname, searchParams } = new URL(url, "http://localhost");
  const path = pathname.replace(/\/+$/, "");

  if (!ROUTES.includes(path)) {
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
