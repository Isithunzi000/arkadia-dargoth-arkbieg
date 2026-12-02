import { test } from "node:test";
import assert from "node:assert/strict";
import { ManualClock } from "../../src/arkbieg/core/clock.js";
import { FatigueEngine } from "../../src/arkbieg/core/engine.js";
import { PaceTracker } from "../../src/arkbieg/core/pace.js";
import { LivePredictor } from "../../src/arkbieg/core/livePrediction.js";

// Scenariusz z testu LIVE: bieg, potem stop. Kierunek i predykcja maja
// reagowac w ciagu 3 s od stopu - zrodlem postoju jest detektor tempa,
// nie histereza ruchu ani oczekiwanie na pierwszy spadek GMCP.

function scenario(stopLevel = 6) {
  const clock = new ManualClock(0);
  const tracker = new PaceTracker(() => clock.now());
  const engine = new FatigueEngine({
    clock,
    histMs: 20_000,
    restMs: 45_000,
    standing: () => tracker.isStanding(),
  });
  const live = new LivePredictor();
  engine.setLevel(1);
  let lvl = 1;
  let moves = 0;
  for (let i = 0; i < 35; i++) {
    clock.advance(670);
    engine.noteMapMove();
    tracker.noteMove();
    moves++;
    if (moves % 7 === 0) { lvl++; engine.setLevel(lvl); }
  }
  assert.equal(lvl, stopLevel);
  return { clock, tracker, engine, live };
}

function predictNow(s: ReturnType<typeof scenario>) {
  const standing = s.tracker.isStanding();
  const trend = s.engine.filteredTrend();
  // tryb widoczny w UI: postoj z detektora; bez probek = bezruch (swieza sesja)
  const mode = !s.tracker.hasSamples() || standing ? "stationary" : "motion";
  return {
    trend,
    mode,
    prediction: s.live.update({
      level: s.engine.level,
      trend,
      mode,
      levelsPerLoc: s.engine.motionLevelsPerLocation(),
      secPerLoc: s.tracker.secondsPerLocation(),
      riseSecPerLevel: s.engine.risingSecondsPerLevel(),
      recoverySecPerLevel: s.engine.recoverySecondsPerLevel(),
      nowMs: s.clock.now(),
    }),
  };
}

test("postoj: kierunek zielony w ciagu 3 s od stopu (nie 20-35 s)", () => {
  const s = scenario();
  s.clock.advance(3_000); // 3 s po ostatnim kroku - ponad gorny prog 2.5 s
  assert.equal(s.tracker.isStanding(), true);
  assert.equal(s.engine.filteredTrend(), "falling");
});

test("postoj: kierunek w trakcie biegu bez zmian (rising)", () => {
  const s = scenario();
  // ostatni krok byl teraz - bieg
  assert.equal(s.tracker.isStanding(), false);
  assert.equal(s.engine.filteredTrend(), "rising");
});

test("postoj: predykcja nie dryfuje w gore po stopie", () => {
  const s = scenario();
  s.clock.advance(3_000);
  const r = predictNow(s);
  assert.equal(r.mode, "stationary");
  assert.notEqual(r.prediction.kind, "rise-motion");
  assert.notEqual(r.prediction.kind, "rise-stationary");
});

test("postoj: po zmierzonym spadku predykcja pokazuje regeneracje", () => {
  const s = scenario();
  s.clock.advance(3_000);
  s.engine.setLevel(5); // pierwszy spadek GMCP po postoju
  const r = predictNow(s);
  assert.equal(r.prediction.kind, "recovery");
});

test("postoj: kierunek bez zmierzonego spadku od razu po detekcji postoju", () => {
  const s = scenario();
  s.clock.advance(3_000);
  // bez zadnego zdarzenia spadku - mimo to nie czerwony ani neutralny
  assert.equal(s.engine.filteredTrend(), "falling");
});

test("postoj: sufit skali 9/9 stojac = bez kierunku (reguła dna i sufitu)", () => {
  const clock = new ManualClock(0);
  const tracker = new PaceTracker(() => clock.now());
  const engine = new FatigueEngine({
    clock,
    histMs: 20_000,
    restMs: 45_000,
    standing: () => tracker.isStanding(),
  });
  engine.setLevel(9);
  for (let i = 0; i < 6; i++) { clock.advance(700); engine.noteMapMove(); tracker.noteMove(); }
  clock.advance(3_000);
  assert.equal(tracker.isStanding(), true);
  assert.equal(engine.filteredTrend(), "stable");
});

test("postoj: dno skali 0/9 stojac = bez kierunku", () => {
  const clock = new ManualClock(0);
  const tracker = new PaceTracker(() => clock.now());
  const engine = new FatigueEngine({
    clock,
    histMs: 20_000,
    restMs: 45_000,
    standing: () => tracker.isStanding(),
  });
  engine.setLevel(0);
  for (let i = 0; i < 6; i++) { clock.advance(700); engine.noteMapMove(); tracker.noteMove(); }
  clock.advance(3_000);
  assert.equal(engine.filteredTrend(), "stable");
});
