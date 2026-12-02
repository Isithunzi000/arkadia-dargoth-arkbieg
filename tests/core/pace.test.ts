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
  clock.advance(2000); // czastkowy 3000 ms, nadal ponizej progu 2x4000
  assert.equal(p.currentSeconds(), 3.65); // 0.35*3000 + 0.65*4000
  clock.advance(6000); // czastkowy 9000 > próg 8000 - postój
  assert.equal(p.currentSeconds(), null);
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

test("tempo biezace: postoj wygasza tempo od wykrycia, bez rosnacej liczby", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove(); // t=0
  clock.advance(700);
  p.noteMove(); // t=700
  clock.advance(700);
  p.noteMove(); // t=1400 - bieg ~0.7 s/krok
  clock.advance(2000); // postój 2 s, ponad próg 1.4 s
  assert.equal(p.currentSeconds(), null); // tempo niewidoczne, nie rosnąca liczba
  clock.advance(3000); // postój 5 s
  assert.equal(p.currentSeconds(), null);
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

test("tempo biezace: marsz 3 s/krok - po zatrzymaniu postój od 2x mediana (6 s)", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove(); // t=0
  clock.advance(3000);
  p.noteMove(); // t=3000 - marsz ~3 s/krok
  clock.advance(7000); // 7 s bez kroku, ponad próg 2x3000 = 6 s
  assert.equal(p.currentSeconds(), null); // tempo wygaszone w postoju
});

test("tempo biezace: próg postoju z mediany okna odporny na wyhamowanie konca", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  for (let i = 0; i < 6; i++) { p.noteMove(); clock.advance(700); } // bieg 0.7 s/krok
  p.noteMove(); clock.advance(2000); // wyhamowanie: 2 s
  p.noteMove(); clock.advance(2000); // i jeszcze 2 s
  // postój od t=8200, teraz 10700: próg z mediany okna = 2x0.7 = 1.4 s
  // (nie z ostatnich 2 odstepow po 2 s!) -> tempo wygaszone
  clock.advance(2500);
  assert.equal(p.currentSeconds(), null);
  assert.equal(p.isStanding(), true);
});

test("tempo biezace: podloga progu 1.2 s przy bardzo szybkim biegu", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  for (let i = 0; i < 6; i++) { p.noteMove(); clock.advance(300); } // bieg 0.3 s/krok
  clock.advance(900); // 3x tempo biegu, ale ponizej podlogi 1.2 s - jeszcze bieg
  const v = p.currentSeconds();
  assert.ok(v !== null && v < 0.9, `oczekiwano wskazania biegu, jest ${v}`);
  clock.advance(600); // razem 1.8 s od ostatniego kroku - ponad podloge
  assert.equal(p.currentSeconds(), null); // postój wygasza tempo
});

test("tempo biezace: rowny chod 2 s/krok nigdy nie jest postojem", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove(); // t=0
  clock.advance(2000);
  p.noteMove(); // t=2000 - pierwsza para, czyste odstępy 2 s
  for (let i = 0; i < 10; i++) {
    clock.advance(2000);
    assert.equal(p.isStanding(), false); // koniec odstępu 2 s < próg 4 s
    assert.notEqual(p.currentSeconds(), null);
    p.noteMove(); // chód 2 s/krok
  }
  clock.advance(5000); // 5 s od ostatniego kroku - ponad próg 4 s
  assert.equal(p.isStanding(), true);
  assert.equal(p.currentSeconds(), null);
});

test("tempo biezace: rowny chod 3 s/krok nigdy nie jest postojem", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove(); // t=0
  clock.advance(3000);
  p.noteMove(); // t=3000 - pierwsza para, czyste odstępy 3 s
  for (let i = 0; i < 20; i++) {
    clock.advance(3000);
    assert.equal(p.isStanding(), false); // koniec odstępu 3 s < próg 6 s
    assert.notEqual(p.currentSeconds(), null);
    p.noteMove(); // chód 3 s/krok
  }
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

test("postoj: swieza sesja bez ruchow = postoj od startu sesji (po 2.5 s)", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  clock.advance(2_000);
  assert.equal(p.isStanding(), false); // ponizej progu 2.5 s
  clock.advance(600); // 2.6 s od startu sesji - ponad próg
  assert.equal(p.isStanding(), true); // postój bez wymogu pierwszych kroków
  assert.equal(p.hasSamples(), false); // brak probek - jawny stan "—"
});

test("postoj: hasSamples true po pierwszej parze ruchow", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove(); clock.advance(700); p.noteMove();
  assert.equal(p.hasSamples(), true);
});

test("postoj: wyjscie zmierzonym krokiem - pojedynczy krok w postoju nie wylacza", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  for (let i = 0; i < 6; i++) { p.noteMove(); clock.advance(700); } // bieg 0.7 s/krok
  clock.advance(2000); // 2 s bez kroku - ponad próg 1.4 s, wejscie w postój
  assert.equal(p.isStanding(), true);
  clock.advance(3000);
  p.noteMove(); // krok przesuniecia: odstep 5.7 s - to nie krok w tempie
  clock.advance(300); // 0.3 s po tym kroku
  assert.equal(p.isStanding(), true); // pojedynczy krok nie wyłączył postoju
  assert.equal(p.currentSeconds(), null);
  clock.advance(700);
  p.noteMove(); // odstep 1.03 s < 0.75x1.4 s - zmierzony krok w tempie
  clock.advance(400);
  assert.equal(p.isStanding(), false); // wyjscie na zmierzonym kroku
  assert.notEqual(p.currentSeconds(), null);
});

test("tempo biezace: przerwa-postoj nie znieksztalca EMA po wznowieniu", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  for (let i = 0; i < 6; i++) { p.noteMove(); clock.advance(700); } // bieg 0.7 s/krok
  clock.advance(10_000); // postój 10 s
  p.noteMove(); // odstep 10.7 s - pominięty w EMA
  clock.advance(700);
  p.noteMove(); // odstep 0.7 s - EMA wraca do poziomu biegu
  clock.advance(350); // cząstkowy 350 ms
  const v = p.currentSeconds();
  assert.ok(v !== null && Math.abs(v - 0.5775) < 1e-9, // 0.35*350 + 0.65*700
    `oczekiwano ~0.58 s/krok, jest ${v}`);
});

test("tempo: odstep-postoj nie wchodzi do mediany okna ani liczby probek", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  for (let i = 0; i < 6; i++) { p.noteMove(); clock.advance(700); } // bieg 0.7 s/krok
  clock.advance(10_000); // postój 10 s
  p.noteMove(); // odstep 10.7 s - zakwalifikowany jako postój
  const stats = p.windowStats();
  assert.equal(stats?.medianSeconds, 0.7);
  assert.equal(stats?.samples, 5); // tylko odstepy biegu
});

test("tempo biezace: pierwszy odstep ponad 15 s nie ziarnkuje EMA (czysty start po zalogowaniu)", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove(); // zdarzenie po zalogowaniu
  clock.advance(60_000);
  p.noteMove(); // para zdarzen bez realnego biegu - odstep liczony w minutach
  clock.advance(300);
  assert.equal(p.currentSeconds(), null); // zero falszywej predkosci po relogu
});

test("tempo biezace: pierwszy odstep w normie ziarnkuje EMA", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.noteMove();
  clock.advance(700);
  p.noteMove();
  clock.advance(300);
  const v = p.currentSeconds();
  assert.ok(v !== null && Math.abs(v - 0.56) < 1e-9, `oczekiwano 0.56 s/krok, jest ${v}`);
});
