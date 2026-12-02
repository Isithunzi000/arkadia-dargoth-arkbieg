import { test } from "node:test";
import assert from "node:assert/strict";
import {
  levelLabel,
  trendColor,
  predictionColor,
  trendArrow,
  directionMark,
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

test("kierunek: strzalki i kropka dla bez zmian", () => {
  assert.equal(directionMark("rising"), "▲");
  assert.equal(directionMark("falling"), "▼");
  assert.equal(directionMark("stable"), "•");
});

test("czas: sekundy i minuty z tylda", () => {
  assert.equal(formatDuration(40_000), "~40 s");
  assert.equal(formatDuration(65_000), "~65 s");
  assert.equal(formatDuration(120_000), "~2 min");
  assert.equal(formatDuration(125_000), "~3 min");
  assert.equal(formatDuration(900_000), "~15 min");
});

test("predykcja: ruchowy wariant do ekstremum z lokacjami i czasem", () => {
  const p: Prediction = { kind: "rise-motion", locToBlock: 20, secToBlock: 70_000 };
  assert.equal(predictionText(p), "za ~20 lokacji ~70 s: całkowicie wycieńczony");
});

test("predykcja: ruchowy wariant w minutach", () => {
  const p: Prediction = { kind: "rise-motion", locToBlock: 350, secToBlock: 1_400_000 };
  assert.equal(predictionText(p), "za ~350 lokacji ~24 min: całkowicie wycieńczony");
});

test("predykcja: bezruch ze wzrostem - wylacznie czas do ekstremum", () => {
  const p: Prediction = { kind: "rise-stationary", secToBlock: 120_000 };
  assert.equal(predictionText(p), "za ~2 min: całkowicie wycieńczony");
});

test("predykcja: regeneracja - licznik do pelnego wypoczecia", () => {
  const p: Prediction = { kind: "recovery", secToFull: 50_000 };
  assert.equal(predictionText(p), "za ~50 s: w pełni wypoczęty");
});

test("predykcja: brak danych - pusty tekst", () => {
  assert.equal(predictionText({ kind: "none" }), "");
});

test("chip: ruch z predykcja do ekstremum", () => {
  const p: Prediction = { kind: "rise-motion", locToBlock: 20, secToBlock: 70_000 };
  assert.equal(
    chipText({ level: 7, prediction: p }),
    "(7/9) · za ~20 lokacji ~70 s: całkowicie wycieńczony",
  );
});

test("chip: bezruch ze wzrostem - tylko czas", () => {
  const p: Prediction = { kind: "rise-stationary", secToBlock: 120_000 };
  assert.equal(
    chipText({ level: 6, prediction: p }),
    "(6/9) · za ~2 min: całkowicie wycieńczony",
  );
});

test("chip: regeneracja", () => {
  const p: Prediction = { kind: "recovery", secToFull: 50_000 };
  assert.equal(
    chipText({ level: 5, prediction: p }),
    "(5/9) · za ~50 s: w pełni wypoczęty",
  );
});

test("chip: bez predykcji sam licznik, bez nazwy i bez strzalki", () => {
  assert.equal(chipText({ level: 3, prediction: { kind: "none" } }), "(3/9)");
});

test("chip: wartosci spoza zakresu zaciskane", () => {
  assert.equal(chipText({ level: 15, prediction: { kind: "none" } }), "(9/9)");
  assert.equal(chipText({ level: -2, prediction: { kind: "none" } }), "(0/9)");
});

test("ton: ukrycie tylko przy pelnym wypoczynku w bezruchu", () => {
  // poziom 0/9 + brak zmian + bezruch — nic do pokazania
  assert.equal(
    chipTone({ level: 0, trend: "stable", mode: "stationary", warningLevel: 6, hideChipAtRest: true }),
    "hidden",
  );
  // regeneracja na niskim poziomie jest widoczna — to wlasnie stan bezruchowy
  assert.equal(
    chipTone({ level: 1, trend: "stable", mode: "stationary", warningLevel: 6, hideChipAtRest: true }),
    "ok",
  );
  assert.equal(
    chipTone({ level: 2, trend: "falling", mode: "stationary", warningLevel: 6, hideChipAtRest: true }),
    "ok",
  );
  // poziom zerowy w ruchu — widoczny
  assert.equal(
    chipTone({ level: 0, trend: "stable", mode: "motion", warningLevel: 6, hideChipAtRest: true }),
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

test("ton: wylaczona kontekstowa widocznosc - poziom 0 widoczny tez w bezruchu", () => {
  assert.equal(
    chipTone({ level: 0, trend: "stable", mode: "stationary", warningLevel: 6, hideChipAtRest: false }),
    "ok",
  );
});

test("kolory: kierunek rosnie czerwony, spada zielony, stabilny neutralny", () => {
  assert.equal(trendColor("rising"), "var(--popup-danger-light)");
  assert.equal(trendColor("falling"), "var(--popup-success-light)");
  assert.equal(trendColor("stable"), "var(--popup-text)");
});

test("kolory: predykcja wzrostu czerwona, regeneracji zielona", () => {
  assert.equal(
    predictionColor({ kind: "rise-motion", locToBlock: 5, secToBlock: 30_000 }),
    "var(--popup-danger-light)",
  );
  assert.equal(
    predictionColor({ kind: "rise-stationary", secToBlock: 30_000 }),
    "var(--popup-danger-light)",
  );
  assert.equal(
    predictionColor({ kind: "recovery", secToFull: 30_000 }),
    "var(--popup-success-light)",
  );
  assert.equal(predictionColor({ kind: "none" }), "var(--popup-text)");
});

test("predykcja: regeneracja bez zmierzonego tempa - jawny brak pomiaru", () => {
  const p: Prediction = { kind: "recovery", secToFull: null };
  assert.equal(predictionText(p), "regeneracja (brak pomiaru)");
});

test("chip: wygasle tempo po postoju pokazuje myslnik, nie pustke", () => {
  // tempo null (>15 s bez ruchu), ale byly ruchy - jawny stan zamiast
  // znikajacego segmentu
  assert.equal(
    chipText({ level: 5, prediction: { kind: "none" }, paceSeconds: null, hasPace: true }),
    "(5/9) · —",
  );
});

test("chip: swieza sesja bez ruchow - bez segmentu tempa", () => {
  assert.equal(
    chipText({ level: 5, prediction: { kind: "none" }, paceSeconds: null, hasPace: false }),
    "(5/9)",
  );
});
