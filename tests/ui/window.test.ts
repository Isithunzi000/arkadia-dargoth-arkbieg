import "./dom.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { ArkBiegWindow } from "../../src/arkbieg/ui/window.js";
import { DEFAULT_SETTINGS } from "../../src/arkbieg/settings/defaults.js";
import type { EngineStats } from "../../src/arkbieg/core/engine.js";

function setup() {
  const changed: unknown[] = [];
  const restored: unknown[] = [];
  const tooltips: { element: unknown; card: unknown }[] = [];
  const win = new ArkBiegWindow(
    { ...DEFAULT_SETTINGS },
    {
      onSettingsChange: (s) => changed.push(s),
      onRestoreDefaults: () => restored.push(true),
    },
    (element, card) => {
      tooltips.push({ element, card });
      return { update: () => undefined, remove: () => undefined };
    },
  );
  return { win, changed, restored, tooltips };
}

test("okno: zakladki Ustawienia i Statystyki", () => {
  const { win } = setup();
  const tabs = Array.from(win.element.querySelectorAll(".dialog-tabs [role='tab']"));
  assert.equal(tabs.length, 2);
  assert.equal(tabs[0].textContent, "Ustawienia");
  assert.equal(tabs[1].textContent, "Statystyki");
});

test("okno: wiersze ustawien z etykietami i zakresami", () => {
  const { win } = setup();
  const labels = Array.from(win.element.querySelectorAll(".arkbieg-row__label")).map(
    (n) => n.textContent,
  );
  assert.ok(labels.includes("Ostrzegaj od poziomu"));
  assert.ok(labels.includes("Zasięg prognozy"));
  assert.ok(labels.includes("Jak długo liczyć ruch po zatrzymaniu"));
  assert.ok(labels.includes("Jak długo uśredniać odczyt w bezruchu"));
  assert.ok(labels.includes("Ukrywaj wskaźnik przy niskim zmęczeniu"));
  const html = win.element.innerHTML;
  assert.ok(html.includes("dozwolone: 3–8"));
  assert.ok(html.includes("dozwolone: 1–30"));
  assert.ok(html.includes("dozwolone: 5–60 s (co 5 s)"));
  assert.ok(html.includes("dozwolone: automatycznie lub 15–120 s (co 5 s)"));
});

test("okno: uklad wierszy - etykieta nad kontrolkami, bez rozciagania", () => {
  const { win } = setup();
  const stepRows = win.element.querySelectorAll(".arkbieg-row--step");
  assert.equal(stepRows.length, 5);
  for (const r of Array.from(stepRows)) {
    const row = r as HTMLElement;
    assert.equal(row.style.flexDirection, "column"); // etykieta nad kontrolkami
    const label = row.querySelector(".arkbieg-row__label");
    assert.ok(label);
    assert.equal(row.firstElementChild, label); // etykieta pierwsza
    const controls = row.querySelector(".arkbieg-row__controls");
    assert.ok(controls); // kontrolki w osobnym wierszu
    assert.ok(controls.querySelector("[data-dir='+']"));
    assert.ok(controls.textContent?.includes("dozwolone"));
  }
  const checkRows = win.element.querySelectorAll(".arkbieg-row--check");
  assert.equal(checkRows.length, 1);
  for (const r of Array.from(checkRows)) {
    const row = r as HTMLElement;
    assert.equal(row.style.flexDirection, "row");
    const label = row.querySelector(".arkbieg-row__label") as HTMLElement;
    assert.ok(label);
    assert.notEqual(label.style.flex, "1"); // etykieta nie rozciaga sie na cala szerokosc
  }
});

test("okno: wartosci krokowe renderowane z jednostkami", () => {
  const { win } = setup();
  const vals = Array.from(win.element.querySelectorAll(".arkbieg-step__val")).map(
    (n) => n.textContent,
  );
  assert.deepEqual(vals, ["6/9", "10", "20 s", "auto", "auto"]);
});

test("okno: przełączanie zakładek", () => {
  const { win } = setup();
  const tabs = Array.from(win.element.querySelectorAll(".dialog-tabs [role='tab']"));
  (tabs[1] as HTMLElement).click();
  assert.equal(win.currentTab, "stats");
  (tabs[0] as HTMLElement).click();
  assert.equal(win.currentTab, "settings");
});

test("okno: strzalki krokowe zmieniaja wartosc i wołają callback", () => {
  const { win, changed } = setup();
  const row = win.element.querySelectorAll(".arkbieg-row")[0];
  const right = row.querySelector("[data-dir='+']") as HTMLElement;
  right.click();
  assert.equal(changed.length, 1);
  const s = changed[0] as { warningLevel: number };
  assert.equal(s.warningLevel, 7);
  // drugi wiersz - zasięg o krok 1
  const row2 = win.element.querySelectorAll(".arkbieg-row")[1];
  (row2.querySelector("[data-dir='+']") as HTMLElement).click();
  const s2 = changed[1] as { horizonLoc: number };
  assert.equal(s2.horizonLoc, 11);
});

test("okno: zaciskanie krokow do zakresow", () => {
  const { win, changed } = setup();
  const row = win.element.querySelectorAll(".arkbieg-row")[0];
  const right = row.querySelector("[data-dir='+']") as HTMLElement;
  for (let i = 0; i < 5; i++) right.click();
  const s = changed[changed.length - 1] as { warningLevel: number };
  assert.equal(s.warningLevel, 8); // max, nie dalej
  const left = row.querySelector("[data-dir='-']") as HTMLElement;
  for (let i = 0; i < 10; i++) left.click();
  const s2 = changed[changed.length - 1] as { warningLevel: number };
  assert.equal(s2.warningLevel, 3); // min
});

test("okno: checkbox zmienia ustawienie", () => {
  const { win, changed } = setup();
  const checks = win.element.querySelectorAll(".arkbieg-check input");
  assert.equal(checks.length, 1); // tylko ukrywanie wskaznika przy odpoczynku
  (checks[0] as HTMLInputElement).click(); // hideChipAtRest false
  const s = changed[0] as { hideChipAtRest: boolean };
  assert.equal(s.hideChipAtRest, false);
});

test("okno: przywroc domyslne", () => {
  const { win, restored } = setup();
  const btn = Array.from(win.element.querySelectorAll("button")).find(
    (b) => b.textContent === "Przywróć domyślne",
  ) as HTMLElement;
  assert.ok(btn);
  btn.click();
  assert.equal(restored.length, 1);
});

test("okno: legenda skali 0-9 na dole", () => {
  const { win } = setup();
  const legend = win.element.querySelector(".arkbieg-legend");
  assert.ok(legend);
  const text = legend?.textContent ?? "";
  for (const name of [
    "w pełni wypoczęty", "wypoczęty", "trochę zmęczony", "zmęczony",
    "bardzo zmęczony", "nieco wyczerpany", "wyczerpany",
    "bardzo wyczerpany", "wycieńczony", "całkowicie wycieńczony",
  ]) {
    assert.ok(text.includes(name), `brak w legendzie: ${name}`);
  }
  assert.ok(text.includes("blokada ruchu"));
});

test("okno: opis wlaczania widzetu zamiast bezuzytecznego checkboxa", () => {
  const { win } = setup();
  const info = win.element.querySelector(".arkbieg-widgetinfo");
  assert.ok(info);
  const text = info?.textContent ?? "";
  assert.ok(text.includes("Widżety")); // menu klienta
  assert.ok(text.includes("ArkBieg")); // pozycja w menu
  // zero sladow po starym checkboxie
  assert.equal(win.element.textContent?.includes("Pokazuj widżet"), false);
});

const STATS: EngineStats = {
  moves: 142,
  blockedMoves: 3,
  levelChanges: 18,
  maxLevel: 8,
  blocks9: 2,
  fullRecoveries: 1,
  sessionMs: 754_000,
  timeOnLevelMs: [100_000, 80_000, 60_000, 40_000, 20_000, 10_000, 0, 0, 0, 0],
  motionMs: 300_000,
  stationaryMs: 454_000,
};

test("okno: statystyki - etykiety i wartosci wyrownane do prawej", () => {
  const { win } = setup();
  win.updateStats(STATS, [
    { pace: "marszem", medianSeconds: 5, samples: 20 },
  ]);
  win.showTab("stats");
  const html = win.element.textContent ?? "";
  for (const label of [
    "Czas sesji", "Pokonane lokacje", "Czas w ruchu", "Czas w bezruchu",
    "Zmiany poziomu", "Maksymalny poziom", "Blokady ruchu (9/9)",
    "Zablokowane próby ruchu", "Pełne regeneracje",
  ]) {
    assert.ok(html.includes(label), `brak: ${label}`);
  }
  assert.ok(html.includes("142"));
  assert.ok(html.includes("12:34")); // 754000 ms
  const vals = Array.from(win.element.querySelectorAll(".arkbieg-stat__val"));
  assert.ok(vals.length > 0);
  for (const v of vals) {
    assert.equal((v as HTMLElement).style.textAlign, "right");
  }
});

test("okno: histogram czasu na poziomach", () => {
  const { win } = setup();
  win.updateStats(STATS, []);
  const bars = win.element.querySelectorAll(".arkbieg-hist__bar");
  assert.equal(bars.length, 10);
  assert.equal((bars[0] as HTMLElement).style.height, "32.3%"); // 100s z sumy 310s
});

test("okno: tempo kroku w statystykach", () => {
  const { win } = setup();
  win.updateStats(STATS, [
    { pace: "marszem", medianSeconds: 5, samples: 20 },
    { pace: "biegiem", medianSeconds: 2.5, samples: 12 },
  ]);
  win.showTab("stats");
  const html = win.element.textContent ?? "";
  assert.ok(html.includes("marsz"));
  assert.ok(html.includes("5 s"));
  assert.ok(html.includes("bieg"));
});

test("okno: tooltipy podpiete dla wierszy ustawien", () => {
  const { win, tooltips } = setup();
  assert.ok(tooltips.length >= 5); // 4 wiersze krokowe + 1 checkbox
  const cards = tooltips.map((t) => t.card) as { click?: string }[];
  assert.ok(cards.every((c) => c !== null && c !== undefined));
});

test("okno: wiersz ustawienia pomiaru regeneracji", () => {
  const { win } = setup();
  const labels = Array.from(win.element.querySelectorAll(".arkbieg-row__label")).map(
    (n) => n.textContent,
  );
  assert.ok(labels.includes("Jak długo uśredniać odczyt regeneracji"));
  const html = win.element.innerHTML;
  assert.ok(html.includes("dozwolone: automatycznie lub 30–120 s (co 5 s)"));
});

test("okno: piaty wiersz krokowy z domyslnym automatycznym pomiarem", () => {
  const { win } = setup();
  const stepRows = win.element.querySelectorAll(".arkbieg-row--step");
  assert.equal(stepRows.length, 5);
  const vals = Array.from(win.element.querySelectorAll(".arkbieg-step__val")).map(
    (n) => n.textContent,
  );
  assert.deepEqual(vals, ["6/9", "10", "20 s", "auto", "auto"]);
});

test("okno: stepper automatycznego okna — cykl auto -> min -> ... -> max -> auto", () => {
  const { win, changed } = setup();
  const row = win.element.querySelectorAll(".arkbieg-row")[3]; // uśrednianie w bezruchu
  const right = row.querySelector("[data-dir='+']") as HTMLElement;
  const left = row.querySelector("[data-dir='-']") as HTMLElement;
  right.click(); // auto -> minimum 15 s
  assert.equal((changed[0] as { smoothMs: unknown }).smoothMs, 15_000);
  left.click(); // 15 s -> auto
  assert.equal((changed[1] as { smoothMs: unknown }).smoothMs, "auto");
  left.click(); // auto -> maksimum 120 s
  assert.equal((changed[2] as { smoothMs: unknown }).smoothMs, 120_000);
  right.click(); // 120 s -> auto
  assert.equal((changed[3] as { smoothMs: unknown }).smoothMs, "auto");
});

test("okno: stepper regeneracji zaczyna od 30 s", () => {
  const { win, changed } = setup();
  const row = win.element.querySelectorAll(".arkbieg-row")[4]; // regeneracja
  const right = row.querySelector("[data-dir='+']") as HTMLElement;
  right.click(); // auto -> minimum 30 s
  assert.equal((changed[0] as { recoveryMs: unknown }).recoveryMs, 30_000);
});

test("okno: odswiezenie wartosci z zewnatrz pokazuje auto i liczby", () => {
  const { win } = setup();
  win.updateSettings({ ...DEFAULT_SETTINGS, smoothMs: 80_000 });
  const vals = Array.from(win.element.querySelectorAll(".arkbieg-step__val")).map(
    (n) => n.textContent,
  );
  assert.deepEqual(vals, ["6/9", "10", "20 s", "80 s", "auto"]);
});
