import { test } from "node:test";
import assert from "node:assert/strict";
import { predict } from "../../src/arkbieg/core/prediction.js";

const HORIZON = 10;

test("ruch + wzrost: poziom po zasięgu i dystans do blokady", () => {
  const r = predict(
    {
      level: 7,
      trend: "rising",
      mode: "motion",
      levelsPerLoc: 0.1, // 1 poziom na 10 lokacji
      secPerLoc: 3.5,
      riseSecPerLevel: null,
      recoverySecPerLevel: null,
    },
    { horizonLoc: HORIZON },
  );
  assert.equal(r.kind, "rise-motion");
  if (r.kind !== "rise-motion") return;
  assert.equal(r.horizonLevel, 8); // 7 + 0.1*10
  assert.equal(r.horizonLoc, HORIZON);
  assert.equal(r.horizonSec, 35_000); // 10 lok * 3.5 s
  assert.equal(r.locToBlock, 20); // (9-7)/0.1
  assert.equal(r.secToBlock, 70_000);
});

test("ruch + wzrost: zmiana poza horyzont -> najbliższa zmiana jako horyzont", () => {
  const r = predict(
    {
      level: 2,
      trend: "rising",
      mode: "motion",
      levelsPerLoc: 0.02, // 1 poziom na 50 lokacji
      secPerLoc: 4,
      riseSecPerLevel: null,
      recoverySecPerLevel: null,
    },
    { horizonLoc: HORIZON },
  );
  assert.equal(r.kind, "rise-motion");
  if (r.kind !== "rise-motion") return;
  // 2 + floor(0.02*10) = 2 -> podnosimy do najbliższej zmiany
  assert.equal(r.horizonLevel, 3);
  assert.equal(r.horizonLoc, 50); // ceil(1/0.02)
  assert.equal(r.horizonSec, 200_000);
});

test("ruch + wzrost: brak zmierzonego tempa -> brak predykcji", () => {
  const r = predict(
    {
      level: 4,
      trend: "rising",
      mode: "motion",
      levelsPerLoc: null,
      secPerLoc: null,
      riseSecPerLevel: null,
      recoverySecPerLevel: null,
    },
    { horizonLoc: HORIZON },
  );
  assert.equal(r.kind, "none");
});

test("bezruch + wzrost: wyłącznie czas do najbliższej zmiany", () => {
  const r = predict(
    {
      level: 6,
      trend: "rising",
      mode: "stationary",
      levelsPerLoc: null,
      secPerLoc: 4,
      riseSecPerLevel: 40_000,
      recoverySecPerLevel: null,
    },
    { horizonLoc: HORIZON },
  );
  assert.equal(r.kind, "rise-stationary");
  if (r.kind !== "rise-stationary") return;
  assert.equal(r.nextLevel, 7);
  assert.equal(r.secToNext, 40_000);
});

test("regeneracja: licznik do pełnego wypoczęcia", () => {
  const r = predict(
    {
      level: 5,
      trend: "falling",
      mode: "stationary",
      levelsPerLoc: null,
      secPerLoc: null,
      riseSecPerLevel: null,
      recoverySecPerLevel: 10_000,
    },
    { horizonLoc: HORIZON },
  );
  assert.equal(r.kind, "recovery");
  if (r.kind !== "recovery") return;
  assert.equal(r.secToFull, 50_000);
});

test("regeneracja: brak zmierzonego tempa -> nie zgaduje", () => {
  const r = predict(
    {
      level: 5,
      trend: "falling",
      mode: "stationary",
      levelsPerLoc: null,
      secPerLoc: null,
      riseSecPerLevel: null,
      recoverySecPerLevel: null,
    },
    { horizonLoc: HORIZON },
  );
  assert.equal(r.kind, "recovery");
  if (r.kind !== "recovery") return;
  assert.equal(r.secToFull, null);
});

test("poziom zerowy: brak predykcji", () => {
  const r = predict(
    {
      level: 0,
      trend: "stable",
      mode: "stationary",
      levelsPerLoc: null,
      secPerLoc: null,
      riseSecPerLevel: null,
      recoverySecPerLevel: 10_000,
    },
    { horizonLoc: HORIZON },
  );
  assert.equal(r.kind, "none");
});
