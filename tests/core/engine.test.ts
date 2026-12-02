import { test } from "node:test";
import assert from "node:assert/strict";
import { FatigueEngine } from "../../src/arkbieg/core/engine.js";
import { ManualClock } from "../../src/arkbieg/core/clock.js";

function setup(start = 0, histMs = 20_000, smoothMs = 45_000) {
  const clock = new ManualClock(start);
  const engine = new FatigueEngine({ clock, histMs, smoothMs });
  return { clock, engine };
}

test("poziom: pierwszy odczyt ustawia stan bez liczenia zmiany", () => {
  const { engine } = setup();
  engine.setLevel(3);
  assert.equal(engine.level, 3);
  const s = engine.stats();
  assert.equal(s.levelChanges, 0);
  assert.equal(s.maxLevel, 3);
});

test("poziom: wartosci spoza zakresu sa zaciskane", () => {
  const { engine } = setup();
  engine.setLevel(15);
  assert.equal(engine.level, 9);
  engine.setLevel(-4);
  assert.equal(engine.level, 0);
});

test("tryb: bez ruchu stacjonarny, po ruchu ruchowy, histereza 20 s", () => {
  const { clock, engine } = setup();
  engine.noteMapMove();
  assert.equal(engine.workMode(), "motion");
  clock.advance(19_000);
  assert.equal(engine.workMode(), "motion");
  clock.advance(1_000); // razem 20 s
  assert.equal(engine.workMode(), "stationary");
});

test("tryb: kolejny ruch od razu wraca do trybu ruchowego", () => {
  const { clock, engine } = setup();
  engine.noteMapMove();
  clock.advance(60_000);
  assert.equal(engine.workMode(), "stationary");
  engine.noteMapMove();
  assert.equal(engine.workMode(), "motion");
});

test("trend: wzrost w oknie wygladzania", () => {
  const { clock, engine } = setup();
  engine.setLevel(3);
  clock.advance(10_000);
  engine.setLevel(5);
  assert.equal(engine.trend(), "rising");
});

test("trend: spadek w oknie wygladzania", () => {
  const { clock, engine } = setup();
  engine.setLevel(6);
  clock.advance(10_000);
  engine.setLevel(4);
  assert.equal(engine.trend(), "falling");
});

test("trend: oscylacja progu w oknie daje trend stabilny", () => {
  const { clock, engine } = setup();
  engine.setLevel(6);
  clock.advance(8_000);
  engine.setLevel(7);
  clock.advance(8_000);
  engine.setLevel(6);
  assert.equal(engine.trend(), "stable");
});

test("trend: zdarzenia sprzed okna wygladzania nie licza sie", () => {
  const { clock, engine } = setup();
  engine.setLevel(2);
  clock.advance(60_000); // poza okno 45 s
  engine.setLevel(6);
  assert.equal(engine.trend(), "stable");
});

test("regeneracja: zmierzone tempo spadku ~s na poziom", () => {
  const { clock, engine } = setup();
  engine.setLevel(6);
  clock.advance(10_000);
  engine.setLevel(5);
  clock.advance(10_000);
  engine.setLevel(4);
  assert.equal(engine.recoverySecondsPerLevel(), 10_000);
  assert.equal(engine.trend(), "falling");
});

test("wzrost stacjonarny: zmierzone s/poziom z tickow", () => {
  const { clock, engine } = setup();
  engine.setLevel(2);
  clock.advance(40_000);
  engine.setLevel(3);
  clock.advance(40_000);
  engine.setLevel(4);
  assert.equal(engine.risingSecondsPerLevel(), 40_000);
});

test("ruch: tempo wzrostu na lokacje z licznika ruchow", () => {
  const { engine } = setup();
  engine.setLevel(2);
  for (let i = 0; i < 10; i++) engine.noteMapMove();
  engine.setLevel(3); // 10 lokacji na 1 poziom
  assert.equal(engine.motionLevelsPerLocation(), 0.1);
});

test("statystyki: liczniki sesji", () => {
  const { clock, engine } = setup();
  engine.setLevel(4);
  engine.noteMapMove();
  engine.noteMapMove();
  engine.noteBlockedMove();
  clock.advance(5_000);
  engine.setLevel(7);
  engine.setLevel(9);
  engine.setLevel(8);
  engine.setLevel(9);
  clock.advance(5_000);
  engine.setLevel(0);
  const s = engine.stats();
  assert.equal(s.moves, 2);
  assert.equal(s.blockedMoves, 1);
  assert.equal(s.levelChanges, 5);
  assert.equal(s.maxLevel, 9);
  assert.equal(s.blocks9, 2);
  assert.equal(s.fullRecoveries, 1);
  assert.ok(s.sessionMs >= 10_000);
});

test("statystyki: histogram czasu na poziomach", () => {
  const { clock, engine } = setup();
  engine.setLevel(3);
  clock.advance(10_000);
  engine.setLevel(5);
  clock.advance(20_000);
  const s = engine.stats();
  assert.equal(s.timeOnLevelMs[3], 10_000);
  assert.equal(s.timeOnLevelMs[5], 20_000);
});

test("statystyki: rozdzial czasu ruch/bezruch z histerezy", () => {
  const { clock, engine } = setup();
  engine.noteMapMove();
  clock.advance(10_000); // ruch (w oknie histerezy)
  clock.advance(20_000); // 30 s od ruchu -> bezruch od 20 s
  const s = engine.stats();
  assert.equal(s.motionMs, 20_000);
  assert.equal(s.stationaryMs, 10_000);
});

test("parametry okien przez getter reaguja na zmiane ustawien", () => {
  const clock = new ManualClock(0);
  let histMs = 20_000;
  let smoothMs = 45_000;
  const engine = new FatigueEngine({
    clock,
    histMs: () => histMs,
    smoothMs: () => smoothMs,
  });
  engine.noteMapMove();
  clock.advance(15_000);
  histMs = 5000; // gracz skraca histerezę w ustawieniach
  assert.equal(engine.workMode(), "stationary"); // 15 s > nowe 5 s
  engine.setLevel(2); // t=15 s
  clock.advance(10_000); // t=25 s
  engine.setLevel(6); // t=25 s
  assert.equal(engine.trend(), "rising"); // oba odczyty w oknie 45 s
  smoothMs = 5000; // gracz skraca wygładzanie
  assert.equal(engine.trend(), "stable"); // t=15 s poza oknem 5 s — jeden odczyt
});

test("reset: zmiana postaci czysci stan sesji", () => {
  const { engine } = setup();
  engine.setLevel(7);
  engine.noteMapMove();
  engine.reset();
  assert.equal(engine.level, 0);
  const s = engine.stats();
  assert.equal(s.moves, 0);
  assert.equal(s.maxLevel, 0);
  assert.equal(s.levelChanges, 0);
  assert.equal(engine.trend(), "stable");
});

test("trend: w ruchu liczy sie od startu biegu, nie z okresu odpoczynku", () => {
  const { clock, engine } = setup(); // histMs 20 s, smoothMs 45 s
  // stojąca regeneracja 5 -> 2 przez 30 s
  engine.setLevel(5);
  clock.advance(10_000);
  engine.setLevel(4);
  clock.advance(10_000);
  engine.setLevel(3);
  clock.advance(10_000);
  engine.setLevel(2); // t=30 s
  clock.advance(10_000); // t=40 s — przerwa > histMs
  engine.noteMapMove(); // start biegu od poziomu 2
  for (let i = 0; i < 5; i++) {
    clock.advance(300);
    engine.noteMapMove();
  }
  clock.advance(2_000); // t≈43,5 s
  engine.setLevel(3);
  clock.advance(2_000); // t≈45,5 s
  engine.setLevel(4);
  // stary kod: okno 45 s sięga do spadków z odpoczynku (5 vs 4) -> "falling";
  // oczekiwane: porównanie z poziomem startu biegu (2 vs 4) -> "rising"
  assert.equal(engine.trend(), "rising");
});

test("trend: pierwszy wzrost po dlugim bezruchu bez zdarzen w oknie", () => {
  const { clock, engine } = setup();
  engine.setLevel(3); // t=0 — jedyne zdarzenie przez minutę
  clock.advance(60_000); // t=60 s
  engine.noteMapMove(); // start biegu od poziomu 3
  clock.advance(2_000); // t=62 s
  engine.setLevel(4); // jedno zdarzenie w oknie 45 s
  // stary kod: jedno zdarzenie w oknie -> "stable";
  // oczekiwane: wzrost względem poziomu startu biegu -> "rising"
  assert.equal(engine.trend(), "rising");
});

test("trend: w bezruchu nadal usrednia w oknie czasowym", () => {
  const { clock, engine } = setup();
  engine.setLevel(6);
  clock.advance(10_000);
  engine.setLevel(4);
  assert.equal(engine.trend(), "falling"); // bez zmian względem dotychczasowej reguły
});

test("regeneracja: odczyt sprzed 50 s wlicza sie przy oknie pomiaru 60 s", () => {
  const clock = new ManualClock(0);
  const engine = new FatigueEngine({
    clock,
    histMs: 20_000,
    smoothMs: 45_000,
    recoveryMs: 60_000,
  });
  engine.setLevel(3); // t=0
  clock.advance(30_000);
  engine.setLevel(2); // t=30 s — spadek 1 poziom / 30 s, bez ruchu
  clock.advance(50_000); // t=80 s — koniec spadku 50 s temu
  // stary kod: koniec spadku poza oknem 45 s -> null;
  // oczekiwane: okno pomiaru regeneracji 60 s -> 30 s/poziom
  assert.equal(engine.recoverySecondsPerLevel(), 30_000);
});

test("regeneracja: bez okna pomiaru zachowuje sie jak dotychczas", () => {
  const { clock, engine } = setup(); // bez recoveryMs — zgodność wsteczna
  engine.setLevel(6);
  clock.advance(10_000);
  engine.setLevel(5);
  clock.advance(10_000);
  engine.setLevel(4);
  assert.equal(engine.recoverySecondsPerLevel(), 10_000);
});

// --- uśrednianie automatyczne: okno = clamp(4 x mediana odstepow tickow
// z 120 s, podloga 45 s ruch / 60 s regeneracja, sufit 120 s); rzutowania
// typ WindowSetting: "auto" albo liczba milisekund.
test("auto: szybkie zmiany - podloga okna odcina stare pary", () => {
  const clock = new ManualClock(0);
  const engine = new FatigueEngine({
    clock,
    histMs: 20_000,
    smoothMs: "auto",
    recoveryMs: "auto",
  });
  engine.setLevel(6); // t=0
  for (let i = 0; i < 12; i++) {
    clock.advance(5_000);
    engine.setLevel(6 - (i + 1)); // ostatni tick @60 s, odstępy 5 s
  }
  clock.advance(140_000); // t=200 s
  // mediana odstępów 5 s -> okno 20 s -> podłoga 60 s (regeneracja);
  // koniec ostatniego spadku jest 140 s temu -> poza oknem -> brak pomiaru
  assert.equal(engine.recoverySecondsPerLevel(), null);
});

test("auto: sufit 120 s - starsze pary nie wliczaja sie", () => {
  const clock = new ManualClock(0);
  const engine = new FatigueEngine({
    clock,
    histMs: 20_000,
    smoothMs: "auto",
    recoveryMs: "auto",
  });
  engine.setLevel(6); // t=0
  clock.advance(40_000);
  engine.setLevel(5); // t=40 — spadek 40 s/poziom
  clock.advance(60_000);
  engine.setLevel(4); // t=100 — spadek 60 s/poziom, odstępy [40, 60]
  clock.advance(80_000); // t=180 — mediana 50 s -> okno 200 s -> sufit 120 s
  // koniec pierwszego spadku 140 s temu (poza sufitem), drugiego 80 s temu
  assert.equal(engine.recoverySecondsPerLevel(), 60_000);
});

test("auto: trend w bezruchu liczy sie w oknie 4x mediana odstepow", () => {
  const clock = new ManualClock(0);
  const engine = new FatigueEngine({
    clock,
    histMs: 20_000,
    smoothMs: "auto",
    recoveryMs: "auto",
  });
  engine.setLevel(3); // t=0
  clock.advance(10_000);
  engine.setLevel(6); // t=10
  clock.advance(10_000);
  engine.setLevel(5); // t=20 — odstępy 10 s -> okno 40 s -> podłoga 45 s
  clock.advance(30_000); // t=50 — zdarzenie z t=0 jest 50 s temu, poza oknem
  // w oknie 45 s: 6 -> 5 (spadek); nieskończone okno dałoby 3 -> 5 (wzrost)
  assert.equal(engine.trend(), "falling");
});

test("auto: getter funkcyjny dziala jak wartosc prosta", () => {
  const clock = new ManualClock(0);
  const engine = new FatigueEngine({
    clock,
    histMs: 20_000,
    smoothMs: () => "auto",
    recoveryMs: () => "auto",
  });
  engine.setLevel(6); // t=0
  clock.advance(20_000);
  engine.setLevel(5); // t=20
  clock.advance(20_000);
  engine.setLevel(4); // t=40 — odstępy 20 s -> okno 80 s
  clock.advance(50_000); // t=90 — koniec spadku 50 s temu, w oknie 80 s
  assert.equal(engine.recoverySecondsPerLevel(), 20_000);
  assert.equal(engine.trend(), "falling");
});

test("dno: poziom 0 daje kierunek stabilny (warunek ukrycia wskaznika)", () => {
  const { clock, engine } = setup();
  engine.setLevel(2);
  clock.advance(10_000);
  engine.setLevel(0);
  // spadek do zera zamyka kierunek — nizej sie juz nie da
  assert.equal(engine.trend(), "stable");
});

test("sufit: poziom 9 daje kierunek stabilny", () => {
  const { clock, engine } = setup();
  engine.setLevel(7);
  clock.advance(10_000);
  engine.setLevel(9);
  assert.equal(engine.trend(), "stable");
});

test("silnik: filteredTrend wykrywa wzrost po jednym przejsciu", () => {
  const clock = new ManualClock(0);
  const e = new FatigueEngine({ clock, histMs: 20_000, smoothMs: 45_000 });
  e.setLevel(0);
  clock.advance(10_000);
  e.setLevel(1);
  assert.equal(e.filteredTrend(), "rising");
});

test("silnik: filteredTrend stabilny bez zmian poziomu", () => {
  const clock = new ManualClock(0);
  const e = new FatigueEngine({ clock, histMs: 20_000, smoothMs: 45_000 });
  e.setLevel(5);
  clock.advance(30_000);
  assert.equal(e.filteredTrend(), "stable");
});

test("silnik: filteredTrend spadek po regeneracji", () => {
  const clock = new ManualClock(0);
  const e = new FatigueEngine({ clock, histMs: 20_000, smoothMs: 45_000 });
  e.setLevel(9);
  clock.advance(10_000);
  e.setLevel(8);
  assert.equal(e.filteredTrend(), "falling");
});

test("silnik: filteredTrend dno i sufit skali stabilne", () => {
  const clock = new ManualClock(0);
  const e = new FatigueEngine({ clock, histMs: 20_000, smoothMs: 45_000 });
  e.setLevel(0);
  clock.advance(10_000);
  e.setLevel(1);
  clock.advance(60_000);
  e.setLevel(0);
  assert.equal(e.filteredTrend(), "stable");
});
