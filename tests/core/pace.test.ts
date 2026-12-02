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

test("tempo biezace: srednia z ostatnich 3 odstepow z czastkowym", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove(); // t=0
  clock.advance(4000);
  p.noteMove(); // t=4000
  clock.advance(4000);
  p.noteMove(); // t=8000
  clock.advance(1000); // czastkowy odstęp 1000 ms i rosnie
  assert.equal(p.currentSeconds(), 3); // (1000+4000+4000)/3 = 3000 ms
  clock.advance(2000); // czastkowy 3000
  const v = p.currentSeconds();
  assert.ok(v !== null && Math.abs(v - 11 / 3) < 1e-9); // (3000+4000+4000)/3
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

test("tempo biezace: zwalnianie w biegu nadal daje srednia", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove(); // t=0
  clock.advance(700);
  p.noteMove(); // t=700
  clock.advance(700);
  p.noteMove(); // t=1400
  clock.advance(1000); // czastkowy 1000 < 2x700 - jeszcze bieg
  const v = p.currentSeconds();
  assert.ok(v !== null && Math.abs(v - (1000 + 700 + 700) / 3 / 1000) < 1e-9);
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
