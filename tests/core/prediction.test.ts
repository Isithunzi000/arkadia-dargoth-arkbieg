import { test } from "node:test";
import assert from "node:assert/strict";
import { predict } from "../../src/arkbieg/core/prediction.js";

test("ruch + wzrost: lokacje i czas do calkowitego wycienczenia", () => {
  const r = predict({
    level: 7,
    trend: "rising",
    mode: "motion",
    levelsPerLoc: 0.1, // 1 poziom na 10 lokacji
    secPerLoc: 3.5,
    riseSecPerLevel: null,
    recoverySecPerLevel: null,
  });
  assert.equal(r.kind, "rise-motion");
  if (r.kind !== "rise-motion") return;
  assert.equal(r.locToBlock, 20); // (9-7)/0.1
  assert.equal(r.secToBlock, 70_000); // 20 lok * 3.5 s
});

test("ruch + wzrost: pelny szacunek nie zalezy od momentu obserwacji", () => {
  // szacunek opisuje cala droge z biezacego poziomu do ekstremum;
  // uplyw czasu na tym samym poziomie go nie skraca
  const r = predict({
    level: 7,
    trend: "rising",
    mode: "motion",
    levelsPerLoc: 0.1,
    secPerLoc: 3.5,
    riseSecPerLevel: null,
    recoverySecPerLevel: null,
  });
  assert.equal(r.kind, "rise-motion");
  if (r.kind !== "rise-motion") return;
  assert.equal(r.secToBlock, 70_000);
});

test("ruch + wzrost: brak zmierzonego tempa -> brak predykcji", () => {
  const r = predict({
    level: 4,
    trend: "rising",
    mode: "motion",
    levelsPerLoc: null,
    secPerLoc: null,
    riseSecPerLevel: null,
    recoverySecPerLevel: null,
  });
  assert.equal(r.kind, "none");
});

test("bezruch + wzrost: czas do calkowitego wycienczenia", () => {
  const r = predict({
    level: 6,
    trend: "rising",
    mode: "stationary",
    levelsPerLoc: null,
    secPerLoc: 4,
    riseSecPerLevel: 40_000,
    recoverySecPerLevel: null,
  });
  assert.equal(r.kind, "rise-stationary");
  if (r.kind !== "rise-stationary") return;
  // (9-6) * 40 s = 120 s
  assert.equal(r.secToBlock, 120_000);
});

test("regeneracja: licznik do pelnego wypoczecia", () => {
  const r = predict({
    level: 5,
    trend: "falling",
    mode: "stationary",
    levelsPerLoc: null,
    secPerLoc: null,
    riseSecPerLevel: null,
    recoverySecPerLevel: 10_000,
  });
  assert.equal(r.kind, "recovery");
  if (r.kind !== "recovery") return;
  assert.equal(r.secToFull, 50_000); // 5 * 10 s
});

test("regeneracja: brak zmierzonego tempa -> nie zgaduje", () => {
  const r = predict({
    level: 5,
    trend: "falling",
    mode: "stationary",
    levelsPerLoc: null,
    secPerLoc: null,
    riseSecPerLevel: null,
    recoverySecPerLevel: null,
  });
  assert.equal(r.kind, "recovery");
  if (r.kind !== "recovery") return;
  assert.equal(r.secToFull, null);
});

test("poziom zerowy: brak predykcji", () => {
  const r = predict({
    level: 0,
    trend: "stable",
    mode: "stationary",
    levelsPerLoc: null,
    secPerLoc: null,
    riseSecPerLevel: null,
    recoverySecPerLevel: 10_000,
  });
  assert.equal(r.kind, "none");
});
