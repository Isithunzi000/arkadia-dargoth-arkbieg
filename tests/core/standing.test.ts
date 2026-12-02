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

test("postoj: sufit skali 9/9 stojac = spadek (regeneracja od razu)", () => {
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
  // z 9/9 spadek jest jedynym mozliwym kierunkiem — bez czekania na GMCP
  assert.equal(engine.filteredTrend(), "falling");
});

test("postoj: 9/9 stojac = predykcja regeneracji (brak pomiaru bez zmierzonego spadku)", () => {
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
  const s = { clock, tracker, engine, live: new LivePredictor() };
  const r = predictNow(s);
  assert.equal(r.prediction.kind, "recovery");
  // w czystym biegu nie ma zmierzonych spadkow — jawny brak pomiaru
  assert.equal(r.prediction.secToFull, null);
});

test("ruch: sufit skali 9/9 w biegu = bez kierunku (wzrost niemozliwy)", () => {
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
  assert.equal(tracker.isStanding(), false);
  assert.equal(engine.filteredTrend(), "stable");
});

test("postoj: narastanie w bezruchu powyzej poziomu wejscia = wzrost, takze do 9/9", () => {
  const clock = new ManualClock(0);
  const tracker = new PaceTracker(() => clock.now());
  const engine = new FatigueEngine({
    clock,
    histMs: 20_000,
    restMs: 45_000,
    standing: () => tracker.isStanding(),
  });
  engine.setLevel(7);
  for (let i = 0; i < 6; i++) { clock.advance(700); engine.noteMapMove(); tracker.noteMove(); }
  clock.advance(3_000);
  assert.equal(tracker.isStanding(), true);
  engine.filteredTrend(); // tik odswiezania — zapisuje poziom wejscia w postoj
  engine.setLevel(8); // wzrost w bezruchu (walka, ziolo, choroba)
  assert.equal(engine.filteredTrend(), "rising");
  engine.setLevel(9);
  assert.equal(engine.filteredTrend(), "rising");
});

test("wznowienie: po postoju >= 10 s kierunek czysty do GMCP (reset filtra)", () => {
  const s = scenario();
  s.clock.advance(3_000); // wejscie w postoj
  s.engine.filteredTrend(); // tik odswiezania — kotwica poczatku postoju
  s.clock.advance(54_000); // postoj lacznie 57 s
  // szybka seria spadkow — stawka filtra jednoznacznie ujemna
  for (let lvl = 5; lvl >= 2; lvl--) {
    s.clock.advance(1_000);
    s.engine.setLevel(lvl);
  }
  // wznowienie biegu: dwa kroki, wyjscie ze stania zmierzonym odstepem
  s.clock.advance(670); s.engine.noteMapMove(); s.tracker.noteMove();
  s.clock.advance(670); s.engine.noteMapMove(); s.tracker.noteMove();
  assert.equal(s.tracker.isStanding(), false);
  // stara stawka z fazy postoju nie przecieka do fazy biegu
  assert.equal(s.engine.filteredTrend(), "stable");
  const r = predictNow(s);
  assert.equal(r.prediction.kind, "none");
  // pierwszy odczyt GMCP w gore ustawia kierunek (1 przejscie)
  s.engine.setLevel(3);
  assert.equal(s.engine.filteredTrend(), "rising");
});

test("wznowienie: krotki postoj ponizej 10 s NIE resetuje filtra", () => {
  const s = scenario();
  s.clock.advance(3_000); // wejscie w postoj
  s.clock.advance(2_000);
  s.engine.setLevel(5); // spadek w trakcie krotkiego postoju
  // wznowienie po ~5 s stania — ponizej progu resetu
  s.clock.advance(670); s.engine.noteMapMove(); s.tracker.noteMove();
  s.clock.advance(670); s.engine.noteMapMove(); s.tracker.noteMove();
  assert.equal(s.tracker.isStanding(), false);
  // filtr nietkniety: dodatnia stawka z biegu dalej daje wzrost od razu
  assert.equal(s.engine.filteredTrend(), "rising");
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
