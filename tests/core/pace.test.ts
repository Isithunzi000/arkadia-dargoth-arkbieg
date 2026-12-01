import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GAME_PACES,
  parsePaceFromLine,
  PaceTracker,
} from "../../src/arkbieg/core/pace.js";
import { ManualClock } from "../../src/arkbieg/core/clock.js";

test("tempa: lista zgodna z mechanika gry (move.ts klienta + razno)", () => {
  assert.deepEqual([...GAME_PACES], [
    "niespiesznie",
    "marszem",
    "truchtem",
    "biegiem",
    "szybkim biegiem",
    "razno",
  ]);
});

test("parsePaceFromLine: komunikat ruchu z kropka konczaca", () => {
  assert.equal(parsePaceFromLine("Ruszasz marszem na polnoc."), "marszem");
  assert.equal(parsePaceFromLine("Ruszasz truchtem na wschod."), "truchtem");
  assert.equal(parsePaceFromLine("Ruszasz biegiem na zachod."), "biegiem");
  assert.equal(
    parsePaceFromLine("Ruszasz szybkim biegiem na poludnie."),
    "szybkim biegiem",
  );
  assert.equal(parsePaceFromLine("Ruszasz niespiesznie na gore."), "niespiesznie");
  assert.equal(parsePaceFromLine("Ruszasz razno na polnoc."), "razno");
});

test("parsePaceFromLine: odrzuca zablokowane ruchy (przecinek, brak kropki)", () => {
  assert.equal(
    parsePaceFromLine("Ruszasz biegiem na polnoc, lecz geste krzaki zatrzymuja cie."),
    null,
  );
  assert.equal(parsePaceFromLine("Ruszasz biegiem na polnoc"), null);
  assert.equal(parsePaceFromLine("Podazasz za kims na polnoc."), null);
  assert.equal(parsePaceFromLine("Ruszasz marszem na polnoc. Cos innego."), null);
});

test("PaceTracker: mediana odstepow dla biezacego tempa", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.setGamePace("marszem");
  p.noteMove(); // ignorowane: brak poprzedniego ruchu
  for (const ms of [4000, 6000, 5000, 5000, 4000, 6000]) {
    clock.advance(ms);
    p.noteMove();
  }
  // median(4,6,5,5,4,6) = 5
  assert.equal(p.secondsPerLocation(), 5);
});

test("PaceTracker: rozdziela probki per tempo gry", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.setGamePace("marszem");
  clock.advance(5000); p.noteMove();
  clock.advance(5000); p.noteMove();
  p.setGamePace("truchtem");
  clock.advance(2000); p.noteMove();
  clock.advance(2000); p.noteMove();
  assert.equal(p.secondsPerLocation(), 2);
  p.setGamePace("marszem");
  assert.equal(p.secondsPerLocation(), 5);
});

test("PaceTracker: brak probek daje null (nie zgaduje)", () => {
  const p = new PaceTracker(() => 0);
  assert.equal(p.secondsPerLocation(), null);
});

test("PaceTracker: limit probek — najstarsze odpadaja", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now(), 5);
  p.setGamePace("marszem");
  for (let i = 0; i < 7; i++) {
    clock.advance(1000);
    p.noteMove();
  }
  // 5 ostatnich interwalow po 1 s -> mediana 1
  assert.equal(p.secondsPerLocation(), 1);
});

test("PaceTracker: statystyki per tempo dla zakladki statystyk", () => {
  const clock = new ManualClock(0);
  const p = new PaceTracker(() => clock.now());
  p.setGamePace("marszem");
  clock.advance(4000); p.noteMove();
  clock.advance(6000); p.noteMove();
  const stats = p.paceStats();
  assert.equal(stats.length, 1);
  assert.equal(stats[0].pace, "marszem");
  assert.equal(stats[0].medianSeconds, 5);
  assert.equal(stats[0].samples, 2);
});
