// Penangan rute /api/* murni (tanpa http) agar mudah diuji. Mengembalikan { status, body }.

export function handleApi(method, url, store) {
  const { pathname, searchParams } = new URL(url, "http://localhost");
  const path = pathname.replace(/\/+$/, "");

  if (path !== "/api/locations" && path !== "/api/parking/status") {
    return { status: 404, body: { error: "Endpoint tidak ditemukan" } };
  }
  if (method !== "GET" && method !== "HEAD") {
    return { status: 405, body: { error: "Metode tidak diizinkan" } };
  }

  if (path === "/api/locations") return { status: 200, body: { locations: store.listLocations() } };

  const status = store.getStatus(searchParams.get("locationId") || undefined);
  if (!status) return { status: 404, body: { error: "Lokasi tidak ditemukan" } };
  return { status: 200, body: status };
}
