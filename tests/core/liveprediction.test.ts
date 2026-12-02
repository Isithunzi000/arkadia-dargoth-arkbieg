import { test } from "node:test";
import assert from "node:assert/strict";
import { LivePredictor } from "../../src/arkbieg/core/livePrediction.js";
import type { PredictInput } from "../../src/arkbieg/core/prediction.js";

// Jednostki: recoverySecPerLevel/riseSecPerLevel w ms na poziom (jak w
// silniku), secPerLoc w sekundach (jak w PaceTracker).

const STATIONARY_BASE = {
  mode: "stationary",
  levelsPerLoc: null,
  secPerLoc: null,
  riseSecPerLevel: null,
  recoverySecPerLevel: null,
} as const;

test("zywa prognoza: regeneracja odlicza co sekunde", () => {
  const lp = new LivePredictor();
  let now = 0;
  const inp = (level: number): PredictInput & { nowMs: number } => ({
    ...STATIONARY_BASE,
    level,
    trend: "falling",
    recoverySecPerLevel: 10_000,
    nowMs: now,
  });
  let p = lp.update(inp(3));
  assert.deepEqual(p, { kind: "recovery", secToFull: 30_000 });
  now = 5_000;
  p = lp.update(inp(3));
  assert.deepEqual(p, { kind: "recovery", secToFull: 25_000 });
  now = 10_000;
  p = lp.update(inp(3));
  assert.deepEqual(p, { kind: "recovery", secToFull: 20_000 });
});

test("zywa prognoza: nowy odczyt poziomu zakotwicza od nowa", () => {
  const lp = new LivePredictor();
  let now = 0;
  const inp = (level: number): PredictInput & { nowMs: number } => ({
    ...STATIONARY_BASE,
    level,
    trend: "falling",
    recoverySecPerLevel: 10_000,
    nowMs: now,
  });
  lp.update(inp(3));
  now = 5_000;
  lp.update(inp(3));
  now = 6_000; // pakiet GMCP prostuje: poziom jednak 2
  const p = lp.update(inp(2));
  assert.deepEqual(p, { kind: "recovery", secToFull: 20_000 });
});

test("zywa prognoza: wzrost bezruchowy odlicza do wycienczenia", () => {
  const lp = new LivePredictor();
  let now = 0;
  const inp = (level: number): PredictInput & { nowMs: number } => ({
    ...STATIONARY_BASE,
    level,
    trend: "rising",
    riseSecPerLevel: 40_000,
    nowMs: now,
  });
  let p = lp.update(inp(2));
  assert.deepEqual(p, { kind: "rise-stationary", secToBlock: 280_000 });
  now = 40_000;
  p = lp.update(inp(2));
  assert.deepEqual(p, { kind: "rise-stationary", secToBlock: 240_000 });
});

test("zywa prognoza: brak wspolczynnika - szacunek stoi, bez zgadywania", () => {
  const lp = new LivePredictor();
  let now = 0;
  const inp = (level: number): PredictInput & { nowMs: number } => ({
    ...STATIONARY_BASE,
    level,
    trend: "falling",
    recoverySecPerLevel: null,
    nowMs: now,
  });
  let p = lp.update(inp(3));
  assert.deepEqual(p, { kind: "recovery", secToFull: null });
  now = 30_000;
  p = lp.update(inp(3));
  assert.deepEqual(p, { kind: "recovery", secToFull: null });
});

test("zywa prognoza: dno - model nie schodzi ponizej 0 i prognoza gasnie", () => {
  const lp = new LivePredictor();
  let now = 0;
  const inp = (level: number): PredictInput & { nowMs: number } => ({
    ...STATIONARY_BASE,
    level,
    trend: "falling",
    recoverySecPerLevel: 10_000,
    nowMs: now,
  });
  lp.update(inp(1));
  now = 15_000;
  const p = lp.update(inp(1));
  assert.deepEqual(p, { kind: "none" });
});

test("zywa prognoza: w ruchu liczba lokacji do wycienczenia maleje z uplywem czasu", () => {
  const lp = new LivePredictor();
  let now = 0;
  const inp = (level: number): PredictInput & { nowMs: number } => ({
    mode: "motion",
    levelsPerLoc: 0.1,
    secPerLoc: 3.5,
    riseSecPerLevel: null,
    recoverySecPerLevel: null,
    level,
    trend: "rising",
    nowMs: now,
  });
  let p = lp.update(inp(2));
  assert.deepEqual(p, { kind: "rise-motion", locToBlock: 70, secToBlock: 245_000 });
  now = 35_000; // 10 s tempa 3,5 s/lokacja = 1 poziom w modelu
  p = lp.update(inp(2));
  assert.deepEqual(p, { kind: "rise-motion", locToBlock: 60, secToBlock: 210_000 });
});

test("zywa prognoza: zmiana wspolczynnika zakotwicza od nowa", () => {
  const lp = new LivePredictor();
  let now = 0;
  const inp = (recoverySecPerLevel: number): PredictInput & { nowMs: number } => ({
    ...STATIONARY_BASE,
    level: 3,
    trend: "falling",
    recoverySecPerLevel,
    nowMs: now,
  });
  lp.update(inp(10_000));
  now = 5_000;
  lp.update(inp(10_000));
  now = 6_000; // swiezszy pomiar: tempo regeneracji inne
  const p = lp.update(inp(20_000));
  assert.deepEqual(p, { kind: "recovery", secToFull: 60_000 });
});

test("zywa prognoza: reset czysci kotwice", () => {
  const lp = new LivePredictor();
  const inp = (level: number): PredictInput & { nowMs: number } => ({
    ...STATIONARY_BASE,
    level,
    trend: "falling",
    recoverySecPerLevel: 10_000,
    nowMs: 0,
  });
  lp.update(inp(3));
  lp.reset();
  const p = lp.update(inp(3));
  assert.deepEqual(p, { kind: "recovery", secToFull: 30_000 });
});
