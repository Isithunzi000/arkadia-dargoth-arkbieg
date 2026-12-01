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
    sinceChangeMs: 0,
  });
  assert.equal(r.kind, "rise-motion");
  if (r.kind !== "rise-motion") return;
  assert.equal(r.locToBlock, 20); // (9-7)/0.1
  assert.equal(r.secToBlock, 70_000); // 20 lok * 3.5 s
});

test("ruch + wzrost: odliczanie z pozostalego czasu od zmiany poziomu", () => {
  const r = predict({
    level: 7,
    trend: "rising",
    mode: "motion",
    levelsPerLoc: 0.1,
    secPerLoc: 3.5,
    riseSecPerLevel: null,
    recoverySecPerLevel: null,
    sinceChangeMs: 20_000, // minelo 20 s od zmiany
  });
  assert.equal(r.kind, "rise-motion");
  if (r.kind !== "rise-motion") return;
  assert.equal(r.secToBlock, 50_000); // 70 s - 20 s
});

test("ruch + wzrost: odliczanie nie spada ponizej 1 s", () => {
  const r = predict({
    level: 7,
    trend: "rising",
    mode: "motion",
    levelsPerLoc: 0.1,
    secPerLoc: 3.5,
    riseSecPerLevel: null,
    recoverySecPerLevel: null,
    sinceChangeMs: 69_500,
  });
  assert.equal(r.kind, "rise-motion");
  if (r.kind !== "rise-motion") return;
  assert.equal(r.secToBlock, 1_000);
});

test("ruch + wzrost: nieznany punkt odniesienia - pelny szacunek", () => {
  const r = predict({
    level: 7,
    trend: "rising",
    mode: "motion",
    levelsPerLoc: 0.1,
    secPerLoc: 3.5,
    riseSecPerLevel: null,
    recoverySecPerLevel: null,
    sinceChangeMs: null,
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
    sinceChangeMs: 0,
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
    sinceChangeMs: 0,
  });
  assert.equal(r.kind, "rise-stationary");
  if (r.kind !== "rise-stationary") return;
  // (9-6) * 40 s = 120 s
  assert.equal(r.secToBlock, 120_000);
});

test("bezruch + wzrost: odliczanie zmniejsza pozostaly czas", () => {
  const r = predict({
    level: 6,
    trend: "rising",
    mode: "stationary",
    levelsPerLoc: null,
    secPerLoc: 4,
    riseSecPerLevel: 40_000,
    recoverySecPerLevel: null,
    sinceChangeMs: 30_000,
  });
  assert.equal(r.kind, "rise-stationary");
  if (r.kind !== "rise-stationary") return;
  assert.equal(r.secToBlock, 90_000);
});

test("regeneracja: licznik do pelnego wypoczecia z odliczaniem", () => {
  const r = predict({
    level: 5,
    trend: "falling",
    mode: "stationary",
    levelsPerLoc: null,
    secPerLoc: null,
    riseSecPerLevel: null,
    recoverySecPerLevel: 10_000,
    sinceChangeMs: 20_000,
  });
  assert.equal(r.kind, "recovery");
  if (r.kind !== "recovery") return;
  assert.equal(r.secToFull, 30_000); // 5*10 s - 20 s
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
    sinceChangeMs: 0,
  });
  assert.equal(r.kind, "recovery");
  if (r.kind !== "recovery") return;
  assert.equal(r.secToFull, null);
});

test("regeneracja: odliczanie nie spada ponizej 1 s", () => {
  const r = predict({
    level: 5,
    trend: "falling",
    mode: "stationary",
    levelsPerLoc: null,
    secPerLoc: null,
    riseSecPerLevel: null,
    recoverySecPerLevel: 10_000,
    sinceChangeMs: 49_500,
  });
  assert.equal(r.kind, "recovery");
  if (r.kind !== "recovery") return;
  assert.equal(r.secToFull, 1_000);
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
    sinceChangeMs: 0,
  });
  assert.equal(r.kind, "none");
});
