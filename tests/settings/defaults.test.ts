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
  assert.equal(DEFAULT_SETTINGS.smoothMs, "auto");
  assert.equal(DEFAULT_SETTINGS.paceSamples, 60);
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

test("clamp: checkbox - tylko boolean przechodzi", () => {
  const s = clampSettings({ hideChipAtRest: "tak" });
  assert.equal(s.hideChipAtRest, DEFAULT_SETTINGS.hideChipAtRest);
  const s2 = clampSettings({ hideChipAtRest: false });
  assert.equal(s2.hideChipAtRest, false);
});

test("clamp: pusty obiekt daje komplet domyslny", () => {
  assert.deepEqual(clampSettings({}), DEFAULT_SETTINGS);
  assert.deepEqual(clampSettings(undefined), DEFAULT_SETTINGS);
});

test("domyslne: okna automatyczne, podlogi 45/60 s wg pomiarow z logow", () => {
  assert.equal(DEFAULT_SETTINGS.recoveryMs, "auto");
  assert.deepEqual(RANGES.recoveryMs, { min: 30_000, max: 120_000, step: 5000 });
});

test("clamp: okno pomiaru regeneracji zaciskane do 30-120 s", () => {
  const low = clampSettings({ recoveryMs: 5000 });
  assert.equal(low.recoveryMs, 30_000);
  const high = clampSettings({ recoveryMs: 300_000 });
  assert.equal(high.recoveryMs, 120_000);
  const nan = clampSettings({ recoveryMs: "dlugo" });
  assert.equal(nan.recoveryMs, DEFAULT_SETTINGS.recoveryMs);
});

test("domyslne: okna uśredniania automatyczne", () => {
  assert.equal(DEFAULT_SETTINGS.smoothMs, "auto");
  assert.equal(DEFAULT_SETTINGS.recoveryMs, "auto");
});

test("clamp: auto przechodzi, śmieć zastępowany auto, liczby zaciskane", () => {
  const s = clampSettings({ smoothMs: "auto", recoveryMs: 45_000 });
  assert.equal(s.smoothMs, "auto");
  assert.equal(s.recoveryMs, 45_000);
  const s2 = clampSettings({ smoothMs: "szybko", recoveryMs: null });
  assert.equal(s2.smoothMs, "auto");
  assert.equal(s2.recoveryMs, "auto");
  const s3 = clampSettings({ smoothMs: 5_000, recoveryMs: 300_000 });
  assert.equal(s3.smoothMs, 15_000);
  assert.equal(s3.recoveryMs, 120_000);
});
