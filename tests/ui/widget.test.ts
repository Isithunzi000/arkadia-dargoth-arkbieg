import "./dom.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { WidgetView, buildSegments } from "../../src/arkbieg/ui/widget.js";
import type { Prediction } from "../../src/arkbieg/core/prediction.js";

const NOW = 1_800_000_000_000; // dowolna chwila ms

test("pasek: segmenty pokrywaja 10 minut co 10 s", () => {
  const segs = buildSegments([{ t: NOW, level: 5 }], NOW);
  assert.equal(segs.length, 60);
});

test("pasek: poziom na koniec segmentu", () => {
  const segs = buildSegments(
    [
      { t: NOW - 60_000, level: 3 },
      { t: NOW - 30_000, level: 7 },
      { t: NOW, level: 7 },
    ],
    NOW,
  );
  // segmenty starsze niz pierwszy punkt: brak danych
  assert.equal(segs[0].level, null);
  // segment konczacy sie dokladnie w pierwszym punkcie: poziom 3
  const endFirst = segs.findIndex((s) => s.end === NOW - 60_000);
  assert.ok(endFirst > 0);
  assert.equal(segs[endFirst].level, 3);
  // segmenty <30 s: poziom 7
  const lastIdx = segs.length - 1;
  assert.equal(segs[lastIdx].level, 7);
  assert.equal(segs[lastIdx].end, NOW);
});

test("pasek: prawy koniec to teraz", () => {
  const segs = buildSegments([{ t: NOW, level: 0 }], NOW);
  assert.equal(segs[segs.length - 1].end, NOW);
  assert.equal(segs[0].end, NOW - 59 * 10_000);
});

test("pasek: brak punktow - wszystkie segmenty puste", () => {
  const segs = buildSegments([], NOW);
  assert.ok(segs.every((s) => s.level === null));
});

const RISE_MOTION: Prediction = { kind: "rise-motion", locToBlock: 20, secToBlock: 70_000 };
const RECOVERY_PRED: Prediction = { kind: "recovery", secToFull: 40_000 };

test("widzet: bez historii pokazuje kierunek, stan i pusty tor", () => {
  const w = new WidgetView();
  w.update(
    { level: 0, trend: "stable", prediction: { kind: "none" }, history: [] },
    NOW,
  );
  const head = w.element.querySelector(".arkbieg-widget__head");
  assert.equal(head?.textContent, "• w pełni wypoczęty (0/9)");
  const segs = w.element.querySelectorAll(".arkbieg-seg");
  assert.equal(segs.length, 60);
  const last = segs[segs.length - 1] as HTMLElement;
  assert.equal(last.style.opacity, "0.15"); // tor bez danych
});

test("widzet: naglowek z kierunkiem, poziomem i predykcja do ekstremum", () => {
  const w = new WidgetView();
  w.update(
    {
      level: 7, trend: "rising", prediction: RISE_MOTION,
      history: [{ t: NOW, level: 7 }],
    },
    NOW,
  );
  const head = w.element.querySelector(".arkbieg-widget__head");
  assert.equal(
    head?.textContent,
    "▲ bardzo wyczerpany (7/9) · za ~20 lokacji ~70 s: całkowicie wycieńczony",
  );
});

test("widzet: 60 segmentow z kolorami ze skali", () => {
  const w = new WidgetView();
  w.update(
    {
      level: 7, trend: "rising", prediction: RISE_MOTION,
      history: [{ t: NOW, level: 7 }],
    },
    NOW,
  );
  const segs = w.element.querySelectorAll(".arkbieg-seg");
  assert.equal(segs.length, 60);
  const last = segs[segs.length - 1] as HTMLElement;
  assert.equal(last.style.background, "var(--popup-danger-light)"); // poziom 7
});

test("widzet: hover segmentu pokazuje poziom i godzine", () => {
  const w = new WidgetView();
  const t = NOW - 5000;
  w.update(
    {
      level: 7, trend: "rising", prediction: RISE_MOTION,
      history: [{ t, level: 7 }],
    },
    NOW,
  );
  const segs = w.element.querySelectorAll(".arkbieg-seg");
  const last = segs[segs.length - 1] as HTMLElement;
  assert.ok(last.title.includes("7/9"));
  const d = new Date(NOW);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  assert.ok(last.title.includes(`${hh}:${mm}:${ss}`));
});

test("widzet: segment bez danych - tor z gestej mgly, bez koloru skali", () => {
  const w = new WidgetView();
  w.update(
    { level: 7, trend: "rising", prediction: RISE_MOTION, history: [] },
    NOW,
  );
  const segs = w.element.querySelectorAll(".arkbieg-seg");
  const first = segs[0] as HTMLElement;
  assert.equal(first.style.background, "var(--popup-text)"); // tor, nie kolor skali
  assert.equal(first.style.opacity, "0.15");
});

test("widzet: stopka z tempem biezacym pod wykresem", () => {
  const w = new WidgetView();
  w.update(
    { level: 7, trend: "rising", prediction: RISE_MOTION, history: [], paceSeconds: 1.8 },
    NOW,
  );
  const foot = w.element.querySelector(".arkbieg-widget__foot");
  assert.equal(foot?.textContent, "Tempo: 1,8 s/krok");
});

test("widzet: brak pomiarow - jawny komunikat w stopce", () => {
  const w = new WidgetView();
  w.update(
    { level: 7, trend: "rising", prediction: RISE_MOTION, history: [], paceSeconds: null },
    NOW,
  );
  const foot = w.element.querySelector(".arkbieg-widget__foot");
  assert.equal(foot?.textContent, "Tempo: brak pomiarów");
});

test("widzet: stopka tempa w kolorze i rozmiarze naglowka", () => {
  const w = new WidgetView();
  w.update(
    { level: 7, trend: "rising", prediction: RISE_MOTION, history: [], paceSeconds: 1.8 },
    NOW,
  );
  const foot = w.element.querySelector(".arkbieg-widget__foot") as HTMLElement;
  assert.equal(foot.style.color, "var(--popup-text)");
  assert.equal(foot.style.fontSize, "12px");
});

test("widzet: strzalka i predykcja kolorowane, tempo neutralne", () => {
  const w = new WidgetView();
  w.update(
    { level: 7, trend: "falling", prediction: RECOVERY_PRED, history: [], paceSeconds: 1.8 },
    NOW,
  );
  const dir = w.element.querySelector(".arkbieg-widget__dir") as HTMLElement;
  const pred = w.element.querySelector(".arkbieg-widget__pred") as HTMLElement;
  assert.equal(dir.style.color, "var(--popup-success-light)");
  assert.equal(pred.style.color, "var(--popup-success-light)");
  const foot = w.element.querySelector(".arkbieg-widget__foot") as HTMLElement;
  assert.equal(foot.style.color, "var(--popup-text)");
});

test("widzet: predykcja wzrostu czerwona", () => {
  const w = new WidgetView();
  w.update(
    { level: 3, trend: "rising", prediction: RISE_MOTION, history: [], paceSeconds: 1.8 },
    NOW,
  );
  const pred = w.element.querySelector(".arkbieg-widget__pred") as HTMLElement;
  assert.equal(pred.style.color, "var(--popup-danger-light)");
});
