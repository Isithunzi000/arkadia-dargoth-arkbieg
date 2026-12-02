import { test } from "node:test";
import assert from "node:assert/strict";
import { PaceTracker } from "../../src/arkbieg/core/pace.js";
import { ManualClock } from "../../src/arkbieg/core/clock.js";

test("tempo: mediana odstepow miedzy ruchami z okna czasowego", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove(); // pierwszy ruch nie ma poprzednika — bez odstępu
  for (const ms of [4000, 6000, 5000, 5000, 4000, 6000]) {
    clock.advance(ms);
    p.noteMove();
  }
  // median(4,6,5,5,4,6) = 5
  assert.equal(p.secondsPerLocation(), 5);
});

test("tempo: odstepy zakonczone przed oknem nie wchodza do mediany", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove();
  clock.advance(30_000);
  p.noteMove(); // odstęp 30 s, zakończony 60 s temu — poza oknem
  clock.advance(60_000);
  p.noteMove(); // odstęp 60 s, zakończony teraz — w oknie
  assert.equal(p.secondsPerLocation(), 60);
});

test("tempo: brak pary ruchow w oknie daje null (nie zgaduje)", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove();
  clock.advance(10_000);
  p.noteMove(); // odstęp 10 s, zakończony 60 s temu — poza oknem
  clock.advance(60_000);
  assert.equal(p.secondsPerLocation(), null);
  assert.equal(p.windowStats(), null);
});

test("tempo: limit probek - najstarsze odpadaja", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now(), { maxSamples: 5 });
  for (let i = 0; i < 7; i++) {
    clock.advance(1000);
    p.noteMove();
  }
  // 5 ostatnich interwałów po 1 s -> mediana 1
  assert.equal(p.secondsPerLocation(), 1);
});

test("tempo: statystyki dla zakladki - mediana i liczba odstepow", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove();
  clock.advance(4000);
  p.noteMove();
  clock.advance(6000);
  p.noteMove();
  const stats = p.windowStats();
  assert.deepEqual(stats, { medianSeconds: 5, samples: 2 });
});

test("tempo: reset czysci zgromadzone ruchy", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove();
  clock.advance(5000);
  p.noteMove();
  p.reset();
  assert.equal(p.secondsPerLocation(), null);
});

test("tempo biezace: EMA z czastkowym jako najswiezsza probka", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove(); // t=0
  clock.advance(4000);
  p.noteMove(); // t=4000
  clock.advance(4000);
  p.noteMove(); // t=8000 - EMA pelnych odstepow = 4000 ms
  clock.advance(1000); // czastkowy 1000 ms
  assert.equal(p.currentSeconds(), 2.95); // 0.35*1000 + 0.65*4000
  clock.advance(2000); // czastkowy 3000 > próg 2.5 s - stanie
  const v = p.currentSeconds();
  assert.ok(v !== null && Math.abs(v - 3) < 1e-9); // czysty czas od ostatniego kroku
});

test("tempo biezace: jeden ruch to za malo (brak pelnej pary)", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove();
  clock.advance(3000);
  assert.equal(p.currentSeconds(), null);
});

test("tempo biezace: ponad 15 s bez ruchu - koniec tempa", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove();
  clock.advance(4000);
  p.noteMove();
  clock.advance(16_000);
  assert.equal(p.currentSeconds(), null);
});

test("tempo biezace: reset czysci", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove();
  clock.advance(4000);
  p.noteMove();
  clock.advance(1000);
  p.reset();
  assert.equal(p.currentSeconds(), null);
});

test("tempo biezace: stanie - czas od ostatniego kroku 1:1", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove(); // t=0
  clock.advance(700);
  p.noteMove(); // t=700
  clock.advance(700);
  p.noteMove(); // t=1400 - bieg ~0.7 s/krok
  clock.advance(2000); // stanie 2 s, czastkowy 2000 > 2x700
  assert.equal(p.currentSeconds(), 2); // czysty czas stania, nie srednia
  clock.advance(3000); // stanie 5 s
  assert.equal(p.currentSeconds(), 5);
});

test("tempo biezace: zwalnianie w biegu - EMA rosnie plynnie", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove(); // t=0
  clock.advance(700);
  p.noteMove(); // t=700
  clock.advance(700);
  p.noteMove(); // t=1400 - EMA = 700 ms
  clock.advance(1000); // czastkowy 1000 < progu 1.4 s - jeszcze bieg
  const v = p.currentSeconds();
  assert.ok(v !== null && Math.abs(v - 0.805) < 1e-9); // 0.35*1000 + 0.65*700
});

test("tempo biezace: marsz z dlugimi odstepami - stanie od progu", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove(); // t=0
  clock.advance(3000);
  p.noteMove(); // t=3000 - marsz ~3 s/krok
  clock.advance(7000); // stanie 7 s, czastkowy 7000 > 2x3000
  assert.equal(p.currentSeconds(), 7);
});

test("tempo biezace: próg stania z mediany okna odporny na wyhamowanie konca", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  for (let i = 0; i < 6; i++) { p.noteMove(); clock.advance(700); } // bieg 0.7 s/krok
  p.noteMove(); clock.advance(2000); // wyhamowanie: 2 s
  p.noteMove(); clock.advance(2000); // i jeszcze 2 s
  // stanie od t=6200, teraz 10700: próg z mediany okna = 2x0.7 = 1.4 s
  // (nie z ostatnich 2 odstepow po 2 s!) -> czysty czas stania
  clock.advance(2500);
  assert.equal(p.currentSeconds(), 4.5);
});

test("tempo biezace: podloga progu 1.2 s przy bardzo szybkim biegu", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  for (let i = 0; i < 6; i++) { p.noteMove(); clock.advance(300); } // bieg 0.3 s/krok
  clock.advance(900); // 3x tempo biegu, ale ponizej podlogi 1.2 s - jeszcze bieg
  const v = p.currentSeconds();
  assert.ok(v !== null && v < 0.9, `oczekiwano wskazania biegu, jest ${v}`);
  clock.advance(600); // razem 1.8 s od ostatniego kroku - ponad podloge
  assert.equal(p.currentSeconds(), 1.8);
});

test("tempo biezace: sufit progu 2.5 s przy marszu", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  for (let i = 0; i < 4; i++) { p.noteMove(); clock.advance(2000); } // marsz 2 s/krok
  clock.advance(3000); // 5 s od ostatniego kroku - ponad sufit 2.5 s
  assert.equal(p.currentSeconds(), 5);
});

test("postoj: isStanding false w biegu, true po progu z mediany okna", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  for (let i = 0; i < 6; i++) { p.noteMove(); clock.advance(700); } // bieg 0.7 s/krok
  clock.advance(500); // 0.5 s od kroku - bieg
  assert.equal(p.isStanding(), false);
  clock.advance(1000); // 1.5 s od kroku - ponad próg 1.4 s
  assert.equal(p.isStanding(), true);
});

test("postoj: isStanding trzyma sie takze po 15 s bez ruchu (nie wraca do biegu)", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  for (let i = 0; i < 6; i++) { p.noteMove(); clock.advance(700); }
  clock.advance(60_000); // dlugi postój - tempo biezace juz wygaslo
  assert.equal(p.currentSeconds(), null);
  assert.equal(p.isStanding(), true);
});

test("postoj: isStanding false bez zadnych ruchow (swieza sesja)", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  clock.advance(60_000);
  assert.equal(p.isStanding(), false);
  assert.equal(p.hasSamples(), false);
});

test("postoj: hasSamples true po pierwszej parze ruchow", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove(); clock.advance(700); p.noteMove();
  assert.equal(p.hasSamples(), true);
});
