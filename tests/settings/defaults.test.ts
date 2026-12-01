import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SETTINGS,
  RANGES,
  clampSettings,
} from "../../src/arkbieg/settings/defaults.js";

test("domyslne: wartosci wg dokumentacji badan", () => {
  assert.equal(DEFAULT_SETTINGS.warningLevel, 6);
  assert.equal(DEFAULT_SETTINGS.horizonLoc, 10);
  assert.equal(DEFAULT_SETTINGS.histMs, 20_000);
  assert.equal(DEFAULT_SETTINGS.smoothMs, 45_000);
  assert.equal(DEFAULT_SETTINGS.paceSamples, 60);
  assert.equal(DEFAULT_SETTINGS.showWidget, true);
  assert.equal(DEFAULT_SETTINGS.hideChipAtRest, true);
});

test("domyslne: zakresy zgodne z ustaleniami", () => {
  assert.deepEqual(RANGES.warningLevel, { min: 3, max: 8 });
  assert.deepEqual(RANGES.horizonLoc, { min: 1, max: 30 });
  assert.deepEqual(RANGES.histMs, { min: 5000, max: 60_000, step: 5000 });
  assert.deepEqual(RANGES.smoothMs, { min: 15_000, max: 120_000, step: 5000 });
});

test("clamp: wartosci w zakresie przechodza bez zmian", () => {
  const s = clampSettings({ warningLevel: 4, horizonLoc: 15 });
  assert.equal(s.warningLevel, 4);
  assert.equal(s.horizonLoc, 15);
  assert.equal(s.histMs, DEFAULT_SETTINGS.histMs);
});

test("clamp: wartosci spoza zakresu zaciskane", () => {
  const s = clampSettings({ warningLevel: 1, horizonLoc: 99, histMs: 1 });
  assert.equal(s.warningLevel, 3);
  assert.equal(s.horizonLoc, 30);
  assert.equal(s.histMs, 5000);
});

test("clamp: niepoprawne typy i NaN zastepowane domyslnymi", () => {
  const s = clampSettings({
    warningLevel: "wysoki",
    horizonLoc: NaN,
    histMs: null,
    smoothMs: undefined,
  });
  assert.deepEqual(s, DEFAULT_SETTINGS);
});

test("clamp: checkboxy - tylko boolean przechodzi", () => {
  const s = clampSettings({ showWidget: false, hideChipAtRest: "tak" });
  assert.equal(s.showWidget, false);
  assert.equal(s.hideChipAtRest, DEFAULT_SETTINGS.hideChipAtRest);
});

test("clamp: pusty obiekt daje komplet domyslny", () => {
  assert.deepEqual(clampSettings({}), DEFAULT_SETTINGS);
  assert.deepEqual(clampSettings(undefined), DEFAULT_SETTINGS);
});
