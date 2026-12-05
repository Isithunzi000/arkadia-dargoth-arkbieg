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
  assert.ok(labels.includes("Pomiar zmian w bezruchu"));
  assert.ok(labels.includes("Ukrywaj wskaźnik przy 0/9"));
  assert.ok(labels.includes("Okrąg zasięgu na mapie"));
  assert.ok(labels.includes("Serduszko na mapie"));
  // zero śladów po ustawieniach wycofanych do stałych wewnętrznych
  assert.equal(labels.includes("Jak długo liczyć ruch po zatrzymaniu"), false);
  assert.equal(labels.includes("Jak długo uśredniać odczyt regeneracji"), false);
  const html = win.element.innerHTML;
  assert.ok(html.includes("dozwolone: 3–8"));
  assert.ok(html.includes("dozwolone: automatycznie lub 30–120 s (co 5 s)"));
});

test("okno: uklad wierszy - etykieta nad kontrolkami, bez rozciagania", () => {
  const { win } = setup();
  const stepRows = win.element.querySelectorAll(".arkbieg-row--step");
  assert.equal(stepRows.length, 2);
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
  assert.equal(checkRows.length, 3);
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
  assert.deepEqual(vals, ["6/9", "auto"]);
});

test("okno: przelaczanie zakladek", () => {
  const { win } = setup();
  const tabs = Array.from(win.element.querySelectorAll(".dialog-tabs [role='tab']"));
  (tabs[1] as HTMLElement).click();
  assert.equal(win.currentTab, "stats");
  (tabs[0] as HTMLElement).click();
  assert.equal(win.currentTab, "settings");
});

test("okno: strzalki krokowe zmieniaja wartosc i wolaja callback", () => {
  const { win, changed } = setup();
  const row = win.element.querySelectorAll(".arkbieg-row")[0];
  const right = row.querySelector("[data-dir='+']") as HTMLElement;
  right.click();
  assert.equal(changed.length, 1);
  const s = changed[0] as { warningLevel: number };
  assert.equal(s.warningLevel, 7);
  // drugi wiersz - pomiar zmian w bezruchu, auto -> + daje minimum 30 s
  const row2 = win.element.querySelectorAll(".arkbieg-row")[1];
  (row2.querySelector("[data-dir='+']") as HTMLElement).click();
  const s2 = changed[1] as { restMs: number | "auto" };
  assert.equal(s2.restMs, 30_000);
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
  assert.equal(checks.length, 3); // ukrywanie wskaznika + zasieg + serce
  (checks[0] as HTMLInputElement).click(); // hideChipAtRest false
  const s = changed[0] as { hideChipAtRest: boolean };
  assert.equal(s.hideChipAtRest, false);
});

test("okno: checkbox zasiegu na mapie wlacza i wylacza rysowanie", () => {
  const { win, changed } = setup();
  const checks = win.element.querySelectorAll(".arkbieg-check input");
  assert.equal((checks[1] as HTMLInputElement).checked, true); // domyslnie wlaczony
  (checks[1] as HTMLInputElement).click();
  const s = changed[0] as { showMapRange: boolean; hideChipAtRest: boolean };
  assert.equal(s.showMapRange, false);
  assert.equal(s.hideChipAtRest, DEFAULT_SETTINGS.hideChipAtRest); // bez ubocznych zmian
});

test("okno: opisy checkboxow mapy sa proste i zgodne z zasadami kolorow", () => {
  const { win, tooltips } = setup();
  const checks = win.element.querySelectorAll(".arkbieg-check input");
  assert.equal(checks.length, 3);
  const cards = tooltips.map((t) => t.card) as {
    rows: { label: string; content: string }[];
  }[];
  const text = cards.map((c) => c.rows.map((r) => r.content).join("\n")).join("\n");
  // opis serduszka: kierunek prowadzi kolor, bez zargonu
  assert.ok(text.includes("Czerwone — gdy zmęczenie rośnie albo masz 9/9."));
  assert.ok(text.includes("Zielone — gdy zmęczenie spada."));
  // opis okregu: liczony od zmierzonego tempa, bez obietnicy wypelnienia
  assert.ok(text.includes("liczone od zmierzonego tempa"));
  assert.ok(!text.includes("półprzezroczysty"));
});

test("okno: checkbox serca na mapie wlacza i wylacza rysowanie", () => {
  const { win, changed } = setup();
  const checks = win.element.querySelectorAll(".arkbieg-check input");
  assert.equal(checks.length, 3);
  assert.equal((checks[2] as HTMLInputElement).checked, true); // domyslnie wlaczony
  (checks[2] as HTMLInputElement).click();
  const s = changed[0] as { showMapMarker: boolean; showMapRange: boolean };
  assert.equal(s.showMapMarker, false);
  assert.equal(s.showMapRange, DEFAULT_SETTINGS.showMapRange); // bez ubocznych zmian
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
  win.updateStats(STATS, { medianSeconds: 5, samples: 20 });
  win.showTab("stats");
  const html = win.element.textContent ?? "";
  for (const label of [
    "Czas sesji", "Pokonane lokacje", "Czas w ruchu", "Czas w bezruchu",
    "Zmiany poziomu", "Maksymalny poziom", "Blokady ruchu (9/9)",
    "Pełne regeneracje",
  ]) {
    assert.ok(html.includes(label), `brak: ${label}`);
  }
  // licznik wycofany w 1.0.17: zrodlo (gmcp.room.info) bez pelnego
  // pokrycia terenow zglaszalo zawyzone wartosci
  assert.ok(!html.includes("Zablokowane próby ruchu"));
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
  win.updateStats(STATS, null);
  const bars = win.element.querySelectorAll(".arkbieg-hist__bar");
  assert.equal(bars.length, 10);
  assert.equal((bars[0] as HTMLElement).style.height, "32.3%"); // 100s z sumy 310s
});

test("okno: tempo kroku w statystykach", () => {
  const { win } = setup();
  win.updateStats(STATS, { medianSeconds: 5, samples: 20 });
  win.showTab("stats");
  const html = win.element.textContent ?? "";
  assert.ok(html.includes("5 s"));
  assert.ok(html.includes("pomiarów: 20"));
  // bez pomiarów — jednoznaczny komunikat
  win.updateStats(STATS, null);
  assert.ok((win.element.textContent ?? "").includes("brak pomiarów"));
});

test("okno: tooltipy podpiete dla wierszy ustawien", () => {
  const { win, tooltips } = setup();
  assert.ok(tooltips.length >= 3); // 2 wiersze krokowe + 1 checkbox
  const cards = tooltips.map((t) => t.card) as { click?: string }[];
  assert.ok(cards.every((c) => c !== null && c !== undefined));
});

test("okno: jeden wiersz pomiaru zmian w bezruchu (auto lub 30-120 s)", () => {
  const { win } = setup();
  const labels = Array.from(win.element.querySelectorAll(".arkbieg-row__label")).map(
    (n) => n.textContent,
  );
  assert.equal(labels.filter((l) => l === "Pomiar zmian w bezruchu").length, 1);
  const html = win.element.innerHTML;
  assert.ok(html.includes("dozwolone: automatycznie lub 30–120 s (co 5 s)"));
});

test("okno: dwa wiersze krokowe z domyslnym automatycznym pomiarem", () => {
  const { win } = setup();
  const stepRows = win.element.querySelectorAll(".arkbieg-row--step");
  assert.equal(stepRows.length, 2);
  const vals = Array.from(win.element.querySelectorAll(".arkbieg-step__val")).map(
    (n) => n.textContent,
  );
  assert.deepEqual(vals, ["6/9", "auto"]);
});

test("okno: stepper pomiaru w bezruchu - cykl auto -> min -> ... -> max -> auto", () => {
  const { win, changed } = setup();
  const row = win.element.querySelectorAll(".arkbieg-row")[1]; // pomiar zmian w bezruchu
  const right = row.querySelector("[data-dir='+']") as HTMLElement;
  const left = row.querySelector("[data-dir='-']") as HTMLElement;
  right.click(); // auto -> minimum 30 s
  assert.equal((changed[0] as { restMs: unknown }).restMs, 30_000);
  left.click(); // 30 s -> auto
  assert.equal((changed[1] as { restMs: unknown }).restMs, "auto");
  left.click(); // auto -> maksimum 120 s
  assert.equal((changed[2] as { restMs: unknown }).restMs, 120_000);
  right.click(); // 120 s -> auto
  assert.equal((changed[3] as { restMs: unknown }).restMs, "auto");
});

test("okno: odswiezenie wartosci z zewnatrz pokazuje auto i liczby", () => {
  const { win } = setup();
  win.updateSettings({ ...DEFAULT_SETTINGS, restMs: 80_000 });
  const vals = Array.from(win.element.querySelectorAll(".arkbieg-step__val")).map(
    (n) => n.textContent,
  );
  assert.deepEqual(vals, ["6/9", "80 s"]);
});
