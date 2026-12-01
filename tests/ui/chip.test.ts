import "./dom.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { ChipView } from "../../src/arkbieg/ui/chip.js";
import type { Prediction } from "../../src/arkbieg/core/prediction.js";

const RISE_MOTION: Prediction = {
  kind: "rise-motion",
  horizonLevel: 8,
  horizonLoc: 12,
  horizonSec: 40_000,
  locToBlock: 20,
  secToBlock: 70_000,
};

test("chip: struktura z klasami chipow klienta", () => {
  const view = new ChipView(() => undefined);
  assert.ok(view.element.classList.contains("chip"));
  assert.ok(view.element.querySelector(".chip__val"));
});

test("chip: renderuje tekst stanu z predykcja", () => {
  const view = new ChipView(() => undefined);
  view.update({
    level: 7, trend: "rising", mode: "motion",
    prediction: RISE_MOTION, warningLevel: 6, hideChipAtRest: true,
  });
  const val = view.element.querySelector(".chip__val");
  assert.equal(
    val?.textContent,
    "▲ bardzo wyczerpany (7/9) · za ~12 lokacji (~40 s): wycięńczony (8/9)",
  );
});

test("chip: kolor wartosci zawsze z tokena popup-text", () => {
  const view = new ChipView(() => undefined);
  view.update({
    level: 7, trend: "rising", mode: "motion",
    prediction: RISE_MOTION, warningLevel: 6, hideChipAtRest: true,
  });
  const val = view.element.querySelector(".chip__val") as HTMLElement;
  assert.equal(val.style.color, "var(--popup-text)");
});

test("chip: ton ostrzezenia daje klase chip--warn i kropke warning-light", () => {
  const view = new ChipView(() => undefined);
  view.update({
    level: 6, trend: "rising", mode: "motion",
    prediction: RISE_MOTION, warningLevel: 6, hideChipAtRest: true,
  });
  assert.ok(view.element.classList.contains("chip--warn"));
  const dot = view.element.querySelector(".arkbieg-chip__dot") as HTMLElement;
  assert.equal(dot.style.background, "var(--popup-warning-light)");
});

test("chip: poziom 8 daje chip--danger", () => {
  const view = new ChipView(() => undefined);
  view.update({
    level: 8, trend: "rising", mode: "motion",
    prediction: RISE_MOTION, warningLevel: 6, hideChipAtRest: true,
  });
  assert.ok(view.element.classList.contains("chip--danger"));
  const dot = view.element.querySelector(".arkbieg-chip__dot") as HTMLElement;
  assert.equal(dot.style.background, "var(--popup-danger-light)");
});

test("chip: spoczynek na poziomie 0-2 czysci element (ukryty)", () => {
  const view = new ChipView(() => undefined);
  view.update({
    level: 1, trend: "stable", mode: "stationary",
    prediction: { kind: "none" }, warningLevel: 6, hideChipAtRest: true,
  });
  assert.equal(view.element.textContent, "");
  assert.equal(view.element.style.display, "none"); // brak pustej ramki
  assert.ok(!view.element.classList.contains("chip--warn"));
  assert.ok(!view.element.classList.contains("chip--danger"));
});

test("chip: powrot ze spoczynku pokazuje element z powrotem", () => {
  const view = new ChipView(() => undefined);
  view.update({
    level: 1, trend: "stable", mode: "stationary",
    prediction: { kind: "none" }, warningLevel: 6, hideChipAtRest: true,
  });
  assert.equal(view.element.style.display, "none");
  view.update({
    level: 5, trend: "rising", mode: "motion",
    prediction: RISE_MOTION, warningLevel: 6, hideChipAtRest: true,
  });
  assert.equal(view.element.style.display, "");
  assert.ok(view.element.textContent !== "");
});

test("chip: stan neutralny kropka w text-faint, ruch na niskim poziomie success-light", () => {
  const view = new ChipView(() => undefined);
  view.update({
    level: 3, trend: "stable", mode: "motion",
    prediction: { kind: "none" }, warningLevel: 6, hideChipAtRest: true,
  });
  let dot = view.element.querySelector(".arkbieg-chip__dot") as HTMLElement;
  assert.equal(dot.style.background, "var(--popup-text-faint)");
  view.update({
    level: 3, trend: "rising", mode: "motion",
    prediction: { kind: "none" }, warningLevel: 6, hideChipAtRest: true,
  });
  dot = view.element.querySelector(".arkbieg-chip__dot") as HTMLElement;
  assert.equal(dot.style.background, "var(--popup-success-light)");
});

test("chip: klik otwiera okno ustawien", () => {
  let opened = 0;
  const view = new ChipView(() => {
    opened++;
  });
  view.update({
    level: 5, trend: "rising", mode: "motion",
    prediction: RISE_MOTION, warningLevel: 6, hideChipAtRest: true,
  });
  view.element.click();
  assert.equal(opened, 1);
});
