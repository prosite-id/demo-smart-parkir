import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

test("prototype baseline exists", () => {
  assert.equal(existsSync("prototipe/index.html"), true);
});

test("nama website ParkTrack konsisten di prototipe dan aplikasi", () => {
  const titleOf = (html) => /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? "";
  const prototype = readFileSync("prototipe/index.html", "utf8");
  const app = readFileSync("app/index.html", "utf8");

  assert.match(titleOf(prototype), /^ParkTrack\b/);
  assert.match(titleOf(app), /^ParkTrack\b/);
  assert.match(prototype, />ParkTrack</);
});

test("README mendokumentasikan nama ParkTrack", () => {
  assert.match(readFileSync("README.md", "utf8"), /ParkTrack/);
});
