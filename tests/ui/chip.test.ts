import "./dom.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { ChipView } from "../../src/arkbieg/ui/chip.js";
import { formatPaceSeconds } from "../../src/arkbieg/ui/format.js";
import type { Prediction } from "../../src/arkbieg/core/prediction.js";

const RISE_MOTION: Prediction = { kind: "rise-motion", locToBlock: 20, secToBlock: 70_000 };

test("chip: struktura z klasami chipow klienta, ikona zmeczenia i pasek", () => {
  const view = new ChipView(() => undefined);
  assert.ok(view.element.classList.contains("chip"));
  assert.ok(view.element.querySelector(".chip__val"));
  // ikona jak w natywnym wskazniku zmeczenia klienta
  const ico = view.element.querySelector(".chip__ico");
  assert.equal(ico?.textContent, "💤");
  // graficzna reprezentacja zmeczenia: tor + wypelnienie
  assert.ok(view.element.querySelector(".arkbieg-chip__bar"));
  assert.ok(view.element.querySelector(".arkbieg-chip__fill"));
});

test("chip: renderuje licznik i slowna predykcje", () => {
  const view = new ChipView(() => undefined);
  view.update({
    level: 7, trend: "rising", mode: "motion",
    prediction: RISE_MOTION, warningLevel: 6, hideChipAtRest: true,
  });
  const val = view.element.querySelector(".chip__val");
  assert.equal(val?.textContent, "(7/9)");
  const pred = view.element.querySelector(".arkbieg-chip__pred");
  assert.equal(
    pred?.textContent,
    " · za ~20 lokacji ~70 s: całkowicie wycieńczony",
  );
});

test("chip: kierunek obok ikony - strzalki i kropka", () => {
  const view = new ChipView(() => undefined);
  view.update({
    level: 7, trend: "rising", mode: "motion",
    prediction: RISE_MOTION, warningLevel: 6, hideChipAtRest: true,
  });
  const dir = view.element.querySelector(".arkbieg-chip__dir");
  assert.equal(dir?.textContent, "▲");
  view.update({
    level: 7, trend: "falling", mode: "motion",
    prediction: { kind: "recovery", secToFull: 50_000 }, warningLevel: 6, hideChipAtRest: true,
  });
  assert.equal(dir?.textContent, "▼");
  view.update({
    level: 7, trend: "stable", mode: "motion",
    prediction: { kind: "none" }, warningLevel: 6, hideChipAtRest: true,
  });
  assert.equal(dir?.textContent, "•");
});

test("chip: ukrycie czysci tez kierunek", () => {
  const view = new ChipView(() => undefined);
  view.update({
    level: 0, trend: "stable", mode: "stationary",
    prediction: { kind: "none" }, warningLevel: 6, hideChipAtRest: true,
  });
  const dir = view.element.querySelector(".arkbieg-chip__dir");
  assert.equal(dir?.textContent, "");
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

test("chip: ton ostrzezenia daje klase chip--warn i pasek warning-light", () => {
  const view = new ChipView(() => undefined);
  view.update({
    level: 6, trend: "rising", mode: "motion",
    prediction: RISE_MOTION, warningLevel: 6, hideChipAtRest: true,
  });
  assert.ok(view.element.classList.contains("chip--warn"));
  const fill = view.element.querySelector(".arkbieg-chip__fill") as HTMLElement;
  assert.equal(fill.style.background, "var(--popup-warning-light)");
});

test("chip: poziom 8 daje chip--danger i pasek danger-light", () => {
  const view = new ChipView(() => undefined);
  view.update({
    level: 8, trend: "rising", mode: "motion",
    prediction: RISE_MOTION, warningLevel: 6, hideChipAtRest: true,
  });
  assert.ok(view.element.classList.contains("chip--danger"));
  const fill = view.element.querySelector(".arkbieg-chip__fill") as HTMLElement;
  assert.equal(fill.style.background, "var(--popup-danger-light)");
});

test("chip: pasek pokazuje poziom w procentach wypelnienia", () => {
  const view = new ChipView(() => undefined);
  view.update({
    level: 7, trend: "rising", mode: "motion",
    prediction: RISE_MOTION, warningLevel: 6, hideChipAtRest: true,
  });
  const fill = view.element.querySelector(".arkbieg-chip__fill") as HTMLElement;
  assert.equal(fill.style.width, "78%");
  view.update({
    level: 0, trend: "stable", mode: "motion",
    prediction: { kind: "none" }, warningLevel: 6, hideChipAtRest: true,
  });
  assert.equal(fill.style.width, "0%");
});

test("chip: spoczynek na poziomie 0/9 czysci wartosc i chowa element", () => {
  const view = new ChipView(() => undefined);
  view.update({
    level: 0, trend: "stable", mode: "stationary",
    prediction: { kind: "none" }, warningLevel: 6, hideChipAtRest: true,
  });
  const val = view.element.querySelector(".chip__val");
  assert.equal(val?.textContent, "");
  assert.equal(view.element.style.display, "none"); // brak pustej ramki
  assert.ok(!view.element.classList.contains("chip--warn"));
  assert.ok(!view.element.classList.contains("chip--danger"));
});

test("chip: powrot ze spoczynku pokazuje element z powrotem", () => {
  const view = new ChipView(() => undefined);
  view.update({
    level: 0, trend: "stable", mode: "stationary",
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

test("chip: niski poziom - pasek w success-light niezaleznie od trendu", () => {
  const view = new ChipView(() => undefined);
  view.update({
    level: 3, trend: "stable", mode: "motion",
    prediction: { kind: "none" }, warningLevel: 6, hideChipAtRest: true,
  });
  const fill = view.element.querySelector(".arkbieg-chip__fill") as HTMLElement;
  assert.equal(fill.style.background, "var(--popup-success-light)");
  view.update({
    level: 3, trend: "rising", mode: "motion",
    prediction: { kind: "none" }, warningLevel: 6, hideChipAtRest: true,
  });
  const fill2 = view.element.querySelector(".arkbieg-chip__fill") as HTMLElement;
  assert.equal(fill2.style.background, "var(--popup-success-light)");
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

test("chip: tempo biezace miedzy licznikiem a prognoza, bez opisu", () => {
  const view = new ChipView(() => undefined);
  view.update({
    level: 7, trend: "rising", mode: "motion",
    prediction: RISE_MOTION, warningLevel: 6, hideChipAtRest: true,
    paceSeconds: 1.8,
  });
  const val = view.element.querySelector(".chip__val");
  assert.equal(val?.textContent, "(7/9) · 1,8 s/krok");
  const pred = view.element.querySelector(".arkbieg-chip__pred");
  assert.equal(
    pred?.textContent,
    " · za ~20 lokacji ~70 s: całkowicie wycieńczony",
  );
});

test("chip: brak tempa - segment pominiety", () => {
  const view = new ChipView(() => undefined);
  view.update({
    level: 7, trend: "rising", mode: "motion",
    prediction: RISE_MOTION, warningLevel: 6, hideChipAtRest: true,
    paceSeconds: null,
  });
  const val = view.element.querySelector(".chip__val");
  assert.equal(val?.textContent, "(7/9)");
  const pred = view.element.querySelector(".arkbieg-chip__pred");
  assert.equal(
    pred?.textContent,
    " · za ~20 lokacji ~70 s: całkowicie wycieńczony",
  );
});

test("tempo: format z przecinkiem, jedno miejsce po przecinku", () => {
  assert.equal(formatPaceSeconds(1.8), "1,8 s/krok");
  assert.equal(formatPaceSeconds(12.44), "12,4 s/krok");
  assert.equal(formatPaceSeconds(3.06), "3,1 s/krok");
  assert.equal(formatPaceSeconds(9.94), "9,9 s/krok");
});

test("chip: strzalka w gore czerwona, w dol zielona, kropka neutralna", () => {
  const c = new ChipView(() => {});
  c.update({ level: 5, trend: "rising", mode: "motion", prediction: { kind: "none" }, warningLevel: 7, hideChipAtRest: false });
  const dir = c.element.querySelector(".arkbieg-chip__dir") as HTMLElement;
  assert.equal(dir.style.color, "var(--popup-danger-light)");
  c.update({ level: 5, trend: "falling", mode: "stationary", prediction: { kind: "none" }, warningLevel: 7, hideChipAtRest: false });
  assert.equal(dir.style.color, "var(--popup-success-light)");
  c.update({ level: 5, trend: "stable", mode: "stationary", prediction: { kind: "none" }, warningLevel: 7, hideChipAtRest: false });
  assert.equal(dir.style.color, "var(--popup-text)");
});

test("chip: tekst predykcji regeneracji zielony, wyczerpania czerwony", () => {
  const c = new ChipView(() => {});
  c.update({ level: 7, trend: "falling", mode: "stationary", prediction: { kind: "recovery", secToFull: 30_000 }, warningLevel: 7, hideChipAtRest: false });
  const pred = c.element.querySelector(".arkbieg-chip__pred") as HTMLElement;
  assert.equal(pred.style.color, "var(--popup-success-light)");
  c.update({ level: 3, trend: "rising", mode: "motion", prediction: { kind: "rise-motion", locToBlock: 5, secToBlock: 30_000 }, warningLevel: 7, hideChipAtRest: false });
  assert.equal(pred.style.color, "var(--popup-danger-light)");
});

test("chip: wygasle tempo po postoju - myslnik zamiast pustki", () => {
  const view = new ChipView(() => undefined);
  view.update({
    level: 5, trend: "falling", mode: "stationary",
    prediction: { kind: "recovery", secToFull: null },
    warningLevel: 6, hideChipAtRest: true,
    paceSeconds: null, hasPace: true,
  });
  const val = view.element.querySelector(".chip__val");
  assert.equal(val?.textContent, "(5/9) · —");
  const pred = view.element.querySelector(".arkbieg-chip__pred");
  assert.equal(pred?.textContent, " · regeneracja (brak pomiaru)");
});

test("chip: swieza sesja bez ruchow - bez myslnika", () => {
  const view = new ChipView(() => undefined);
  view.update({
    level: 5, trend: "stable", mode: "stationary",
    prediction: { kind: "none" },
    warningLevel: 6, hideChipAtRest: true,
    paceSeconds: null, hasPace: false,
  });
  const val = view.element.querySelector(".chip__val");
  assert.equal(val?.textContent, "(5/9)");
});
