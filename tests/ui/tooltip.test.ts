import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTooltip, paceNoun } from "../../src/arkbieg/ui/tooltip.js";
import type { Prediction } from "../../src/arkbieg/core/prediction.js";

test("tooltip: naglowek i opis klikniecia stale", () => {
  const t = buildTooltip({
    level: 7, trend: "rising", paceName: "marszem",
    prediction: { kind: "none" },
  });
  assert.equal(t.header, "ArkBieg");
  assert.equal(t.click, "otwiera ustawienia (/arkbieg)");
});

test("tooltip: wiersze zmeczenia i tempa gry", () => {
  const t = buildTooltip({
    level: 7, trend: "rising", paceName: "marszem",
    prediction: { kind: "none" },
  });
  const rows = t.rows as { label: string; content: string }[];
  assert.equal(rows[0].label, "Zmęczenie");
  assert.equal(rows[0].content, "bardzo wyczerpany (7/9) ▲");
  assert.equal(rows[1].label, "Tempo gry");
  assert.equal(rows[1].content, "marsz");
});

test("tooltip: predykcja ruchowa dwa wiersze - nastepny poziom i blokada", () => {
  const p: Prediction = {
    kind: "rise-motion",
    horizonLevel: 8,
    horizonLoc: 10,
    horizonSec: 35_000,
    locToBlock: 14,
    secToBlock: 50_000,
  };
  const t = buildTooltip({ level: 7, trend: "rising", paceName: "biegiem", prediction: p });
  const rows = t.rows as { label: string; content: string }[];
  assert.equal(rows[2].label, "Za ~10 lokacji (~35 s)");
  assert.equal(rows[2].content, "wycięńczony (8/9)");
  assert.equal(rows[3].label, "Za ~14 lokacji (~50 s)");
  assert.equal(rows[3].content, "całkowicie wycięńczony (9/9)");
});

test("tooltip: predykcja ruchowa bez drugiego wiersza gdy blokada poza zasiegiem", () => {
  const p: Prediction = {
    kind: "rise-motion",
    horizonLevel: 3,
    horizonLoc: 50,
    horizonSec: 200_000,
    locToBlock: 350,
    secToBlock: 1_400_000,
  };
  const t = buildTooltip({ level: 2, trend: "rising", paceName: "biegiem", prediction: p });
  const rows = t.rows as { label: string; content: string }[];
  assert.equal(rows.length, 3); // zmeczenie, tempo, jedna predykcja
  assert.equal(rows[2].label, "Za ~50 lokacji (~4 min)");
});

test("tooltip: regeneracja jako wiersz licznika", () => {
  const t = buildTooltip({
    level: 5, trend: "falling", paceName: null,
    prediction: { kind: "recovery", secToFull: 50_000 },
  });
  const rows = t.rows as { label: string; content: string }[];
  assert.equal(rows[1].label, "W pełni wypoczęty");
  assert.equal(rows[1].content, "za ~50 s");
});

test("tooltip: spadek bez tempa regeneracji - wiersz bez zgadywania", () => {
  const t = buildTooltip({
    level: 5, trend: "falling", paceName: "marszem",
    prediction: { kind: "recovery", secToFull: null },
  });
  const rows = t.rows as { label: string; content: string }[];
  assert.equal(rows.length, 2); // tylko zmeczenie i tempo
});

test("tooltip: brak tempa gry - wiersz pominiety", () => {
  const t = buildTooltip({
    level: 3, trend: "stable", paceName: null,
    prediction: { kind: "none" },
  });
  const rows = t.rows as { label: string; content: string }[];
  assert.equal(rows.length, 1);
});

test("tempo: rzeczowniki z form komunikatu", () => {
  assert.equal(paceNoun("marszem"), "marsz");
  assert.equal(paceNoun("truchtem"), "trucht");
  assert.equal(paceNoun("biegiem"), "bieg");
  assert.equal(paceNoun("szybkim biegiem"), "szybki bieg");
  assert.equal(paceNoun("niespiesznie"), "niespieszny krok");
  assert.equal(paceNoun("razno"), "razno");
});
