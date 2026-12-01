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

const RISE_MOTION: Prediction = {
  kind: "rise-motion",
  horizonLevel: 8,
  horizonLoc: 12,
  horizonSec: 40_000,
  locToBlock: 20,
  secToBlock: 70_000,
};

test("widzet: wylaczony - element oprozniony (klient ukrywa plate)", () => {
  const w = new WidgetView();
  w.update(
    { visible: false, level: 3, trend: "stable", prediction: { kind: "none" }, history: [{ t: NOW, level: 3 }] },
    NOW,
  );
  assert.equal(w.element.childNodes.length, 0);
  assert.equal(w.element.textContent, "");
});

test("widzet: wlaczony bez historii pokazuje stan i pusty tor", () => {
  const w = new WidgetView();
  w.update(
    { visible: true, level: 0, trend: "stable", prediction: { kind: "none" }, history: [] },
    NOW,
  );
  const head = w.element.querySelector(".arkbieg-widget__head");
  assert.equal(head?.textContent, "w pełni wypoczęty (0/9)");
  const segs = w.element.querySelectorAll(".arkbieg-seg");
  assert.equal(segs.length, 60);
  const last = segs[segs.length - 1] as HTMLElement;
  assert.equal(last.style.opacity, "0.15"); // tor bez danych
});

test("widzet: naglowek z poziomem i predykcja", () => {
  const w = new WidgetView();
  w.update(
    {
      visible: true, level: 7, trend: "rising", prediction: RISE_MOTION,
      history: [{ t: NOW, level: 7 }],
    },
    NOW,
  );
  const head = w.element.querySelector(".arkbieg-widget__head");
  assert.equal(
    head?.textContent,
    "▲ bardzo wyczerpany (7/9) · za ~12 lokacji (~40 s): wycięńczony (8/9)",
  );
});

test("widzet: 60 segmentow z kolorami ze skali", () => {
  const w = new WidgetView();
  w.update(
    {
      visible: true, level: 7, trend: "rising", prediction: RISE_MOTION,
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
      visible: true, level: 7, trend: "rising", prediction: RISE_MOTION,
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
    { visible: true, level: 7, trend: "rising", prediction: RISE_MOTION, history: [] },
    NOW,
  );
  const segs = w.element.querySelectorAll(".arkbieg-seg");
  const first = segs[0] as HTMLElement;
  assert.equal(first.style.background, "var(--popup-text)"); // tor, nie kolor skali
  assert.equal(first.style.opacity, "0.15");
});
