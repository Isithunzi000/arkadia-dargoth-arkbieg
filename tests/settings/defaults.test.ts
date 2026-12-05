import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SETTINGS,
  RANGES,
  clampSettings,
} from "../../src/arkbieg/settings/defaults.js";

test("domyslne: wartosci wg dokumentacji badan", () => {
  assert.equal(DEFAULT_SETTINGS.warningLevel, 6);
  assert.equal(DEFAULT_SETTINGS.restMs, "auto");
  assert.equal(DEFAULT_SETTINGS.hideChipAtRest, true);
  assert.equal(DEFAULT_SETTINGS.showMapRange, true);
  assert.equal(DEFAULT_SETTINGS.showMapMarker, true);
});

test("domyslne: zakresy zgodne z ustaleniami", () => {
  assert.deepEqual(RANGES.warningLevel, { min: 3, max: 8 });
  assert.deepEqual(RANGES.restMs, { min: 30_000, max: 120_000, step: 5000 });
});

test("domyslne: zero pozornych ustawien (histereza i limit probek sa stalymi wewnetrznymi)", () => {
  assert.equal("histMs" in DEFAULT_SETTINGS, false);
  assert.equal("smoothMs" in DEFAULT_SETTINGS, false);
  assert.equal("recoveryMs" in DEFAULT_SETTINGS, false);
  assert.equal("paceSamples" in DEFAULT_SETTINGS, false);
});

test("clamp: wartosci w zakresie przechodza bez zmian", () => {
  const s = clampSettings({ warningLevel: 4, restMs: 45_000 });
  assert.equal(s.warningLevel, 4);
  assert.equal(s.restMs, 45_000);
  assert.equal(s.hideChipAtRest, DEFAULT_SETTINGS.hideChipAtRest);
});

test("clamp: wartosci spoza zakresu zaciskane", () => {
  const s = clampSettings({ warningLevel: 1, restMs: 5_000 });
  assert.equal(s.warningLevel, 3);
  assert.equal(s.restMs, 30_000);
});

test("clamp: niepoprawne typy i NaN zastepowane domyslnymi", () => {
  const s = clampSettings({
    warningLevel: "wysoki",
    restMs: undefined,
  });
  assert.deepEqual(s, DEFAULT_SETTINGS);
});

test("clamp: checkbox - tylko boolean przechodzi", () => {
  const s = clampSettings({ hideChipAtRest: "tak" });
  assert.equal(s.hideChipAtRest, DEFAULT_SETTINGS.hideChipAtRest);
  const s2 = clampSettings({ hideChipAtRest: false });
  assert.equal(s2.hideChipAtRest, false);
});

test("clamp: showMapRange - tylko boolean przechodzi", () => {
  const s = clampSettings({ showMapRange: "tak" });
  assert.equal(s.showMapRange, DEFAULT_SETTINGS.showMapRange);
  const s2 = clampSettings({ showMapRange: false });
  assert.equal(s2.showMapRange, false);
});

test("clamp: showMapMarker - tylko boolean przechodzi", () => {
  const s = clampSettings({ showMapMarker: "tak" });
  assert.equal(s.showMapMarker, DEFAULT_SETTINGS.showMapMarker);
  const s2 = clampSettings({ showMapMarker: false });
  assert.equal(s2.showMapMarker, false);
});

test("clamp: pusty obiekt daje komplet domyslny", () => {
  assert.deepEqual(clampSettings({}), DEFAULT_SETTINGS);
  assert.deepEqual(clampSettings(undefined), DEFAULT_SETTINGS);
});

test("clamp: okno pomiaru w bezruchu zaciskane do 30-120 s, auto i smiec daja auto", () => {
  assert.equal(clampSettings({ restMs: 5_000 }).restMs, 30_000);
  assert.equal(clampSettings({ restMs: 300_000 }).restMs, 120_000);
  assert.equal(clampSettings({ restMs: "dlugo" }).restMs, "auto");
  assert.equal(clampSettings({ restMs: "auto" }).restMs, "auto");
});

test("clamp: klucze ze starego zapisu sa ignorowane (migracja bez sztuczek)", () => {
  const s = clampSettings({ histMs: 5_000, smoothMs: 15_000, recoveryMs: 30_000, paceSamples: 10 });
  assert.deepEqual(s, DEFAULT_SETTINGS);
});
