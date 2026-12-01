import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTooltip } from "../../src/arkbieg/ui/tooltip.js";
import type { Prediction } from "../../src/arkbieg/core/prediction.js";

test("tooltip: naglowek i opis klikniecia stale", () => {
  const t = buildTooltip({
    level: 7, trend: "rising",
    prediction: { kind: "none" },
  });
  assert.equal(t.header, "ArkBieg");
  assert.equal(t.click, "otwiera ustawienia (/arkbieg)");
});

test("tooltip: wiersz zmeczenia bez tempa gry", () => {
  const t = buildTooltip({
    level: 7, trend: "rising",
    prediction: { kind: "none" },
  });
  const rows = t.rows as { label: string; content: string }[];
  assert.equal(rows[0].label, "Zmęczenie");
  assert.equal(rows[0].content, "bardzo wyczerpany (7/9) ▲");
  assert.equal(rows.length, 1);
});

test("tooltip: predykcja ruchowa jeden wiersz do calkowitego wycienczenia", () => {
  const p: Prediction = { kind: "rise-motion", locToBlock: 14, secToBlock: 50_000 };
  const t = buildTooltip({ level: 7, trend: "rising", prediction: p });
  const rows = t.rows as { label: string; content: string }[];
  assert.equal(rows[1].label, "Za ~14 lokacji (~50 s)");
  assert.equal(rows[1].content, "całkowicie wycieńczony (9/9)");
});

test("tooltip: predykcja ruchowa w minutach", () => {
  const p: Prediction = { kind: "rise-motion", locToBlock: 350, secToBlock: 1_400_000 };
  const t = buildTooltip({ level: 2, trend: "rising", prediction: p });
  const rows = t.rows as { label: string; content: string }[];
  assert.equal(rows[1].label, "Za ~350 lokacji (~24 min)");
  assert.equal(rows.length, 2); // zmeczenie + predykcja
});

test("tooltip: regeneracja jako wiersz licznika", () => {
  const t = buildTooltip({
    level: 5, trend: "falling",
    prediction: { kind: "recovery", secToFull: 50_000 },
  });
  const rows = t.rows as { label: string; content: string }[];
  assert.equal(rows[1].label, "W pełni wypoczęty");
  assert.equal(rows[1].content, "za ~50 s");
});

test("tooltip: spadek bez tempa regeneracji — tylko zmeczenie", () => {
  const t = buildTooltip({
    level: 5, trend: "falling",
    prediction: { kind: "recovery", secToFull: null },
  });
  const rows = t.rows as { label: string; content: string }[];
  assert.equal(rows.length, 1);
});
