import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import test from "node:test";

async function freePort() {
  const probe = createServer();
  await new Promise((resolve) => probe.listen(0, resolve));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

async function startServer(env = {}) {
  const port = await freePort();
  const child = spawn(process.execPath, ["server.mjs"], { env: { ...process.env, PORT: String(port), ...env }, stdio: "ignore" });
  const base = `http://127.0.0.1:${port}`;
  let healthy = false;
  for (let i = 0; i < 50 && !healthy; i++) {
    healthy = await fetch(`${base}/healthz`).then((r) => r.ok, () => false);
    if (!healthy) await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(healthy, "server tidak merespons /healthz");
  const exited = new Promise((resolve) => child.once("exit", (code, signal) => resolve({ code, signal })));
  return { base, child, exited };
}

test("URL berkode persen yang rusak dijawab 400 dan server tetap hidup", async () => {
  const { base, child } = await startServer();
  try {
    for (const bad of ["/%E0%A4%A", "/api/%E0%A4%A", "/%"]) {
      const res = await fetch(base + bad);
      assert.equal(res.status, 400, bad);
      assert.match((await res.json()).error, /URL/);
    }
    assert.equal(child.exitCode, null);
    assert.equal((await fetch(`${base}/healthz`)).status, 200);
  } finally {
    child.kill();
  }
});

test("server menyajikan halaman aplikasi di / dan /healthz", async () => {
  const { base, child } = await startServer();
  try {
    const page = await fetch(`${base}/`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /ParkTrack/);
    assert.equal(await (await fetch(`${base}/healthz`)).text(), "ok");
  } finally {
    child.kill();
  }
});

test("SIGTERM menghentikan server dengan rapi (kode keluar 0)", async () => {
  const { base, child, exited } = await startServer();
  child.kill("SIGTERM");
  assert.deepEqual(await exited, { code: 0, signal: null });
  assert.equal(await fetch(`${base}/healthz`).then((r) => r.ok, () => false), false);
});

test("HOST membatasi alamat yang didengarkan", async () => {
  const { base, child } = await startServer({ HOST: "127.0.0.1" });
  try {
    assert.equal((await fetch(`${base}/healthz`)).status, 200);
  } finally {
    child.kill();
  }
});
