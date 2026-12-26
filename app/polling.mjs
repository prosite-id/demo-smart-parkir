// Pembaruan berkala tanpa DOM milik sendiri: dokumen dan timer disuntikkan agar mudah diuji.
// Tab yang tersembunyi dilewati; saat tab terlihat lagi data langsung diperbarui.
export function startPolling(load, { intervalMs, doc = document, setTimer = setInterval, clearTimer = clearInterval }) {
  const refresh = () => {
    if (!doc.hidden) load();
  };
  const timer = setTimer(refresh, intervalMs);
  doc.addEventListener("visibilitychange", refresh);
  return () => {
    clearTimer(timer);
    doc.removeEventListener("visibilitychange", refresh);
  };
}
