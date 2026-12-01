import { test } from "node:test";
import assert from "node:assert/strict";
import {
  levelLabel,
  trendArrow,
  formatDuration,
  predictionText,
  chipText,
  chipTone,
} from "../../src/arkbieg/ui/format.js";
import type { Prediction } from "../../src/arkbieg/core/prediction.js";

test("etykieta: nazwa poziomu z licznikiem", () => {
  assert.equal(levelLabel(5), "nieco wyczerpany (5/9)");
  assert.equal(levelLabel(9), "całkowicie wycieńczony (9/9)");
  assert.equal(levelLabel(0), "w pełni wypoczęty (0/9)");
});

test("etykieta: wartosci spoza zakresu zaciskane", () => {
  assert.equal(levelLabel(-2), "w pełni wypoczęty (0/9)");
  assert.equal(levelLabel(15), "całkowicie wycieńczony (9/9)");
});

test("trend: strzalki tylko przy kierunku", () => {
  assert.equal(trendArrow("rising"), "▲");
  assert.equal(trendArrow("falling"), "▼");
  assert.equal(trendArrow("stable"), "");
});

test("czas: sekundy i minuty z tylda", () => {
  assert.equal(formatDuration(40_000), "~40 s");
  assert.equal(formatDuration(65_000), "~65 s");
  assert.equal(formatDuration(120_000), "~2 min");
  assert.equal(formatDuration(125_000), "~3 min");
  assert.equal(formatDuration(900_000), "~15 min");
});

test("predykcja: ruchowy wariant z lokacjami i czasem", () => {
  const p: Prediction = {
    kind: "rise-motion",
    horizonLevel: 8,
    horizonLoc: 10,
    horizonSec: 35_000,
    locToBlock: 20,
    secToBlock: 70_000,
  };
  assert.equal(predictionText(p), "za ~10 lokacji (~35 s): wycieńczony (8/9)");
});

test("predykcja: ruchowy poza zasiegiem - najblizsza zmiana", () => {
  const p: Prediction = {
    kind: "rise-motion",
    horizonLevel: 3,
    horizonLoc: 50,
    horizonSec: 200_000,
    locToBlock: 350,
    secToBlock: 1_400_000,
  };
  assert.equal(predictionText(p), "za ~50 lokacji (~4 min): zmęczony (3/9)");
});

test("predykcja: bezruch - wylacznie czas", () => {
  const p: Prediction = { kind: "rise-stationary", nextLevel: 7, secToNext: 40_000 };
  assert.equal(predictionText(p), "za ~40 s: bardzo wyczerpany (7/9)");
});

test("predykcja: regeneracja - licznik do pelnego wypoczecia", () => {
  const p: Prediction = { kind: "recovery", secToFull: 50_000 };
  assert.equal(predictionText(p), "w pełni wypoczęty za ~50 s");
});

test("predykcja: brak danych - pusty tekst", () => {
  assert.equal(predictionText({ kind: "none" }), "");
});

test("chip: ruch z predykcja", () => {
  const p: Prediction = {
    kind: "rise-motion",
    horizonLevel: 8,
    horizonLoc: 12,
    horizonSec: 40_000,
    locToBlock: 20,
    secToBlock: 70_000,
  };
  assert.equal(
    chipText({ level: 7, prediction: p }),
    "(7/9) · za ~12 lokacji (~40 s): wycieńczony (8/9)",
  );
});

test("chip: bezruch - tylko czas", () => {
  const p: Prediction = { kind: "rise-stationary", nextLevel: 7, secToNext: 40_000 };
  assert.equal(
    chipText({ level: 6, prediction: p }),
    "(6/9) · za ~40 s: bardzo wyczerpany (7/9)",
  );
});

test("chip: regeneracja", () => {
  const p: Prediction = { kind: "recovery", secToFull: 50_000 };
  assert.equal(
    chipText({ level: 5, prediction: p }),
    "(5/9) · w pełni wypoczęty za ~50 s",
  );
});

test("chip: bez predykcji sam licznik, bez nazwy i bez strzalki", () => {
  assert.equal(chipText({ level: 3, prediction: { kind: "none" } }), "(3/9)");
});

test("chip: wartosci spoza zakresu zaciskane", () => {
  assert.equal(chipText({ level: 15, prediction: { kind: "none" } }), "(9/9)");
  assert.equal(chipText({ level: -2, prediction: { kind: "none" } }), "(0/9)");
});

test("ton: spoczynek ukrywa chip", () => {
  assert.equal(
    chipTone({ level: 1, trend: "stable", mode: "stationary", warningLevel: 6, hideChipAtRest: true }),
    "hidden",
  );
  // ten sam poziom w ruchu - chip widoczny
  assert.equal(
    chipTone({ level: 1, trend: "stable", mode: "motion", warningLevel: 6, hideChipAtRest: true }),
    "ok",
  );
});

test("ton: poziom ponad progiem ostrzezenia", () => {
  assert.equal(
    chipTone({ level: 6, trend: "rising", mode: "motion", warningLevel: 6, hideChipAtRest: true }),
    "warn",
  );
});

test("ton: blokada w zasiegu predykcji albo poziom 8+", () => {
  assert.equal(
    chipTone({ level: 8, trend: "rising", mode: "motion", warningLevel: 6, hideChipAtRest: true }),
    "danger",
  );
});

test("ton: wylaczona kontekstowa widocznosc - poziom 1 widoczny tez w bezruchu", () => {
  assert.equal(
    chipTone({ level: 1, trend: "stable", mode: "stationary", warningLevel: 6, hideChipAtRest: false }),
    "ok",
  );
});
