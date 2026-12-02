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

test("wznowienie: po postoju >= 10 s kierunek zakladany w gore do GMCP (reset filtra)", () => {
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
  // stara stawka z fazy postoju nie przecieka do fazy biegu; od 1.0.21
  // ruszenie zaklada wzrost — kierunek i predykcja od razu, GMCP prostuje
  assert.equal(s.engine.filteredTrend(), "rising");
  const r = predictNow(s);
  assert.equal(r.prediction.kind, "rise-motion");
  // pierwszy odczyt GMCP w gore ustawia kierunek (1 przejscie)
  s.engine.setLevel(3);
  assert.equal(s.engine.filteredTrend(), "rising");
});

test("wznowienie: krotki postoj zeruje stawke — kierunek zakladany w gore do pierwszego GMCP", () => {
  const s = scenario();
  s.clock.advance(3_000); // wejscie w postoj
  s.clock.advance(2_000);
  s.engine.filteredTrend(); // tik odswiezania (co 1 s) — kotwica postoju
  s.engine.setLevel(5); // spadek w trakcie krotkiego postoju
  // wznowienie po ~5 s stania
  s.clock.advance(670); s.engine.noteMapMove(); s.tracker.noteMove();
  s.clock.advance(670); s.engine.noteMapMove(); s.tracker.noteMove();
  assert.equal(s.tracker.isStanding(), false);
  s.engine.filteredTrend(); // tik odswiezania (co 1 s) — zerowanie przy wyjsciu
  // bez przecieku ujemnej stawki z postoju kierunek nie pokazuje
  // regeneracji w biegu — od 1.0.21 ruszenie zaklada wzrost
  assert.equal(s.engine.filteredTrend(), "rising");
  // pierwszy wzrost po wznowieniu ustawia kierunek po 1 przejsciu;
  // kroki co 2 s utrzymuja tryb biegu
  for (let i = 0; i < 10; i++) {
    s.clock.advance(2_000);
    s.engine.noteMapMove();
    s.tracker.noteMove();
  }
  s.engine.setLevel(6);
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

// Relog na 9/9 bez ruchu: postój liczony od startu sesji — kierunek,
// regeneracja i wektor z pomiarem bez jednego kroku w sesji.
test("postoj: 9/9 po zalogowaniu bez ruchu = spadek i regeneracja od razu", () => {
  const clock = new ManualClock(0);
  const tracker = new PaceTracker(() => clock.now());
  const engine = new FatigueEngine({
    clock,
    histMs: 20_000,
    restMs: 45_000,
    standing: () => tracker.isStanding(),
  });
  engine.setLevel(9); // poziom ze snapshotu przy zalogowaniu
  clock.advance(3_000); // ponad próg 2.5 s bez kroków w sesji
  assert.equal(tracker.isStanding(), true);
  assert.equal(engine.filteredTrend(), "falling");
  const live = new LivePredictor();
  const r = live.update({
    level: engine.level,
    trend: engine.filteredTrend(),
    mode: "stationary",
    levelsPerLoc: engine.motionLevelsPerLocation(),
    secPerLoc: tracker.secondsPerLocation(),
    riseSecPerLevel: engine.risingSecondsPerLevel(),
    recoverySecPerLevel: engine.recoverySecondsPerLevel(),
    nowMs: clock.now(),
  });
  assert.equal(r.kind, "recovery");
  assert.equal(r.secToFull, null); // brak pomiaru - "regeneracja (brak pomiaru)"
});

test("postoj: spadki 9-8-7 bez ruchu po zalogowaniu = wektor regeneracji z pomiarem", () => {
  const clock = new ManualClock(0);
  const tracker = new PaceTracker(() => clock.now());
  const engine = new FatigueEngine({
    clock,
    histMs: 20_000,
    restMs: 45_000,
    standing: () => tracker.isStanding(),
  });
  const live = new LivePredictor();
  engine.setLevel(9);
  clock.advance(3_000);
  assert.equal(engine.filteredTrend(), "falling"); // kotwica postoju
  clock.advance(13_000);
  engine.setLevel(8);
  clock.advance(10_000);
  engine.setLevel(7);
  const r = live.update({
    level: engine.level,
    trend: engine.filteredTrend(),
    mode: "stationary",
    levelsPerLoc: engine.motionLevelsPerLocation(),
    secPerLoc: tracker.secondsPerLocation(),
    riseSecPerLevel: engine.risingSecondsPerLevel(),
    recoverySecPerLevel: engine.recoverySecondsPerLevel(),
    nowMs: clock.now(),
  });
  assert.equal(r.kind, "recovery");
  // 7 poziomów x mediana(16 s, 10 s) = 13 s - w ms; pierwszy spadek mierzony
  // od zalogowania (16 s), nie od kotwicy postoju (13 s) - czas przed kotwicą
  // też jest realnym czasem regeneracji na poziomie 9
  assert.equal(r.secToFull, 91_000);
});

// Zapamiętana stawka regeneracji (1.0.18): ostatni świeży pomiar służy jako
// zapas, gdy okno czasowe jest puste (wznowiony bieg wymazał odstępy), ale
// tylko młodszy niż 5 minut; w RAM, zerowane przy zmianie postaci.
const setupRecovery = () => {
  const clock = new ManualClock(0);
  const tracker = new PaceTracker(() => clock.now());
  const engine = new FatigueEngine({
    clock,
    histMs: 20_000,
    restMs: 45_000,
    standing: () => tracker.isStanding(),
  });
  return { clock, engine };
};

// jeden spadek 9->8 po 16 s + 8->7 po 10 s = mediana 13 s, koniec okna ~45 s
const measureRecovery = (engine: FatigueEngine, clock: ManualClock) => {
  engine.setLevel(9);
  clock.advance(16_000);
  engine.setLevel(8);
  clock.advance(10_000);
  engine.setLevel(7);
  clock.advance(20_000); // wyjście poza koniec ostatniego odstępu
  return engine.recoverySecondsPerLevel(); // 13_000, zapisuje stawkę
};

test("regeneracja: zapamiętana stawka służy jako zapas gdy okno puste", () => {
  const { clock, engine } = setupRecovery();
  assert.equal(measureRecovery(engine, clock), 13_000);
  clock.advance(60_000); // okno 45 s puste, wiek stawki 60 s < 5 min
  assert.equal(engine.recoverySecondsPerLevel(), 13_000);
});

test("regeneracja: zapas wygasa po 5 minutach bez świeżego pomiaru", () => {
  const { clock, engine } = setupRecovery();
  measureRecovery(engine, clock);
  clock.advance(60_000);
  assert.equal(engine.recoverySecondsPerLevel(), 13_000); // jeszcze żywy
  clock.advance(4 * 60_000 + 15_000); // łącznie ponad 5 min od zapisu
  assert.equal(engine.recoverySecondsPerLevel(), null);
});

test("regeneracja: świeży pomiar nadpisuje zapamiętaną stawkę", () => {
  const { clock, engine } = setupRecovery();
  measureRecovery(engine, clock);
  clock.advance(60_000); // zapas 13 s działa
  assert.equal(engine.recoverySecondsPerLevel(), 13_000);
  clock.advance(120_000);
  engine.setLevel(8); // wzrost w biegu - rodziela pary historii
  clock.advance(20_000);
  engine.setLevel(7); // nowy spadek po 20 s
  clock.advance(25_000); // koniec odstępu w oknie 45 s
  assert.equal(engine.recoverySecondsPerLevel(), 20_000); // świeży nadpisuje
  clock.advance(60_000); // okno puste, nowy zapas młodszy niż 5 min
  assert.equal(engine.recoverySecondsPerLevel(), 20_000);
});

test("regeneracja: zmiana postaci zeruje zapamiętaną stawkę", () => {
  const { clock, engine } = setupRecovery();
  measureRecovery(engine, clock);
  clock.advance(60_000);
  assert.equal(engine.recoverySecondsPerLevel(), 13_000);
  engine.reset();
  assert.equal(engine.recoverySecondsPerLevel(), null);
});

test("regeneracja: puste okno bez zapisanego pomiaru = brak pomiaru", () => {
  const { engine } = setupRecovery();
  assert.equal(engine.recoverySecondsPerLevel(), null);
});

// Zapamiętana stawka narastania w bezruchu (1.0.19): ten sam mechanizm
// co przy regeneracji — ostatni świeży pomiar służy jako zapas, gdy okno
// czasowe jest puste (długi bieg wymazał odstępy bezruchowe), ale tylko
// młodszy niż 5 minut; w RAM, zerowane przy zmianie postaci.
const measureRising = (engine: FatigueEngine, clock: ManualClock) => {
  engine.setLevel(5);
  clock.advance(20_000);
  engine.setLevel(6); // wzrost 1: odstęp 20 s
  clock.advance(10_000);
  engine.setLevel(7); // wzrost 2: odstęp 10 s
  clock.advance(20_000); // wyjście poza koniec ostatniego odstępu
  return engine.risingSecondsPerLevel(); // 15_000, zapisuje stawkę
};

test("narastanie: zapamiętana stawka służy jako zapas gdy okno puste", () => {
  const { clock, engine } = setupRecovery();
  assert.equal(measureRising(engine, clock), 15_000);
  clock.advance(60_000); // okno 45 s puste, wiek stawki 60 s < 5 min
  assert.equal(engine.risingSecondsPerLevel(), 15_000);
});

test("narastanie: zapas wygasa po 5 minutach bez świeżego pomiaru", () => {
  const { clock, engine } = setupRecovery();
  measureRising(engine, clock);
  clock.advance(60_000);
  assert.equal(engine.risingSecondsPerLevel(), 15_000); // jeszcze żywy
  clock.advance(4 * 60_000 + 15_000); // łącznie ponad 5 min od zapisu
  assert.equal(engine.risingSecondsPerLevel(), null);
});

test("narastanie: świeży pomiar nadpisuje zapamiętaną stawkę", () => {
  const { clock, engine } = setupRecovery();
  measureRising(engine, clock);
  clock.advance(60_000); // zapas 15 s działa
  assert.equal(engine.risingSecondsPerLevel(), 15_000);
  clock.advance(120_000);
  engine.setLevel(8); // wzrost w biegu - rodziela pary historii
  clock.advance(25_000);
  engine.setLevel(9); // nowy wzrost po 25 s
  clock.advance(25_000); // koniec odstępu w oknie 45 s
  assert.equal(engine.risingSecondsPerLevel(), 25_000); // świeży nadpisuje
  clock.advance(60_000); // okno puste, nowy zapas młodszy niż 5 min
  assert.equal(engine.risingSecondsPerLevel(), 25_000);
});

test("narastanie: zmiana postaci zeruje zapamiętaną stawkę", () => {
  const { clock, engine } = setupRecovery();
  measureRising(engine, clock);
  clock.advance(60_000);
  assert.equal(engine.risingSecondsPerLevel(), 15_000);
  engine.reset();
  assert.equal(engine.risingSecondsPerLevel(), null);
});

test("narastanie: puste okno bez zapisanego pomiaru = brak pomiaru", () => {
  const { engine } = setupRecovery();
  assert.equal(engine.risingSecondsPerLevel(), null);
});

// Kierunek po wznowieniu (1.0.20): limit dt korekty filtra + zerowanie
// stawki przy KAŻDYM wyjściu z postoju. Zgłoszone LIVE: po postoju
// wektora brak albo pokazywał złą stronę — impuls wzrostu 0.4/dt był
// rozcieńczany pełnym odstępem między zdarzeniami GMCP (w biegu GMCP
// przychodzi niemal tylko przy zmianach poziomu), więc kierunek po
// wznowieniu pojawiał się dopiero po kilku wzrostach albo wcale; a
// krótki postój (poniżej dawnego progu 10 s) nie zerował filtra —
// ujemna stawka z regeneracji przeciekała do fazy biegu.
// Od 1.0.21 wyjście zakłada wzrost, więc asercje „kierunek czysty do
// GMCP" z tego i starszych bloków zastąpiono zachowaniem „zakładany
// wzrost" (blok 1.0.21 niżej); zerowanie stawki i limit dt zostają.
const setupResume = () => {
  const clock = new ManualClock(0);
  const tracker = new PaceTracker(() => clock.now());
  const engine = new FatigueEngine({
    clock,
    histMs: 20_000,
    restMs: 45_000,
    standing: () => tracker.isStanding(),
  });
  return { clock, tracker, engine };
};

test("wznowienie 1.0.20: pierwszy wzrost po długim postoju daje kierunek po 1 przejściu (dt ponad limit)", () => {
  const { clock, tracker, engine } = setupResume();
  engine.setLevel(4);
  const step = () => {
    clock.advance(670);
    engine.noteMapMove();
    tracker.noteMove();
  };
  for (let i = 0; i < 10; i++) step();
  clock.advance(30_000); // wejście w postój
  engine.filteredTrend(); // tik odświeżania — kotwica początku postoju
  clock.advance(30_000);
  engine.setLevel(3); // spadek w postoju (regeneracja)
  clock.advance(20_000); // postój łącznie ~80 s
  step();
  step(); // wyjście ze stania zmierzonym odstępem
  assert.equal(tracker.isStanding(), false);
  engine.filteredTrend(); // tik odświeżania (co 1 s) — zerowanie przy wyjściu
  // 40 s biegu bez zdarzenia GMCP — w biegu GMCP przychodzi niemal
  // wyłącznie przy zmianach poziomu, więc dt pierwszego wzrostu
  // wynosi dziesiątki sekund; kroki co 2 s utrzymują tryb biegu
  for (let i = 0; i < 20; i++) {
    clock.advance(2_000);
    engine.noteMapMove();
    tracker.noteMove();
  }
  engine.setLevel(4); // pierwszy wzrost po wznowieniu
  assert.equal(engine.filteredTrend(), "rising");
});

test("wznowienie 1.0.20: krótki postój nie przecieka ujemnej stawki do fazy biegu", () => {
  const { clock, tracker, engine } = setupResume();
  engine.setLevel(5);
  const step = () => {
    clock.advance(670);
    engine.noteMapMove();
    tracker.noteMove();
  };
  for (let i = 0; i < 10; i++) step();
  clock.advance(5_000); // krótki postój (poniżej dawnego progu 10 s)
  engine.filteredTrend(); // tik odświeżania (co 1 s) — kotwica postoju
  engine.setLevel(4); // spadek w trakcie postoju
  step();
  step(); // wznowienie
  assert.equal(tracker.isStanding(), false);
  engine.filteredTrend(); // tik odświeżania (co 1 s) — zerowanie przy wyjściu
  // brak przecieku: nie „falling" z fazy regeneracji; od 1.0.21 ruszenie
  // zakłada wzrost — kierunek od razu, GMCP prostuje w razie potrzeby
  assert.equal(engine.filteredTrend(), "rising");
  for (let i = 0; i < 20; i++) {
    clock.advance(2_000);
    engine.noteMapMove();
    tracker.noteMove();
  }
  engine.setLevel(5); // pierwszy wzrost — dt ponad limit
  assert.equal(engine.filteredTrend(), "rising");
});

test("wznowienie 1.0.20: wolne tempo 60 s na poziom daje kierunek po 1 przejściu", () => {
  const clock = new ManualClock(0);
  const engine = new FatigueEngine({ clock, histMs: 20_000, restMs: 45_000 });
  engine.setLevel(3);
  clock.advance(60_000);
  engine.setLevel(4);
  assert.equal(engine.filteredTrend(), "rising");
});


// Kierunek po wznowieniu (1.0.21): wyjście z postoju zakłada wzrost —
// ruszenie = zmęczenie. Składowe wektora ruchu (średnia poziomów/
// lokację z sesji, tempo kroku z zapisu co 60 s) przeżywają postój;
// zamrożony był wyłącznie kierunek: filtr bez impulsu GMCP daje
// "stable", a predykcja na "stable" zwraca "none". Założenie pokazuje
// kierunek od razu po wznowieniu; pierwszy odczyt GMCP prostuje —
// spadek regeneracji tuż po starcie wygrywa z założeniem pomiarem.
// Sufit 9/9 zamyka założenie (wzrost niemożliwy), dno 0/9 = stabilny.
test("wznowienie 1.0.21: kierunek w górę od razu po wznowieniu, przed pierwszym GMCP", () => {
  const { clock, tracker, engine } = setupResume();
  engine.setLevel(4);
  const step = () => {
    clock.advance(670);
    engine.noteMapMove();
    tracker.noteMove();
  };
  for (let i = 0; i < 10; i++) step();
  clock.advance(30_000); // wejście w postój
  engine.filteredTrend(); // tik — kotwica początku postoju
  clock.advance(30_000);
  engine.setLevel(3); // spadek w postoju (regeneracja)
  clock.advance(20_000); // postój łącznie ~80 s
  step();
  step(); // wznowienie zmierzonym odstępem
  assert.equal(tracker.isStanding(), false);
  engine.filteredTrend(); // tik — wyjście: zerowanie stawki + założenie wzrostu
  // 40 s biegu bez zdarzenia GMCP — w biegu GMCP przychodzi niemal
  // wyłącznie przy zmianach poziomu; kroki co 2 s utrzymują tryb biegu
  for (let i = 0; i < 20; i++) {
    clock.advance(2_000);
    engine.noteMapMove();
    tracker.noteMove();
  }
  assert.equal(engine.filteredTrend(), "rising"); // założenie, nie pomiar
});

test("wznowienie 1.0.21: pierwszy spadek GMCP prostuje założenie do spadku", () => {
  const { clock, tracker, engine } = setupResume();
  engine.setLevel(4);
  const step = () => {
    clock.advance(670);
    engine.noteMapMove();
    tracker.noteMove();
  };
  for (let i = 0; i < 10; i++) step();
  clock.advance(30_000); // postój
  engine.filteredTrend(); // tik — kotwica postoju
  clock.advance(30_000);
  engine.setLevel(3); // spadek w postoju
  clock.advance(20_000);
  step();
  step(); // wznowienie
  assert.equal(tracker.isStanding(), false);
  engine.filteredTrend(); // tik — wyjście: założenie wzrostu
  for (let i = 0; i < 10; i++) {
    clock.advance(2_000);
    engine.noteMapMove();
    tracker.noteMove();
  }
  engine.setLevel(2); // regeneracja jeszcze dobiega — GMCP prostuje
  assert.equal(engine.filteredTrend(), "falling");
  for (let i = 0; i < 10; i++) {
    clock.advance(2_000);
    engine.noteMapMove();
    tracker.noteMove();
  }
  engine.filteredTrend(); // bez nowego impulsu kierunek mierzony, nie założony
});

test("wznowienie 1.0.21: pierwszy wzrost GMCP potwierdza kierunek", () => {
  const { clock, tracker, engine } = setupResume();
  engine.setLevel(4);
  const step = () => {
    clock.advance(670);
    engine.noteMapMove();
    tracker.noteMove();
  };
  for (let i = 0; i < 10; i++) step();
  clock.advance(30_000); // postój
  engine.filteredTrend(); // tik — kotwica postoju
  clock.advance(30_000);
  engine.setLevel(3); // spadek w postoju
  clock.advance(20_000);
  step();
  step(); // wznowienie
  assert.equal(tracker.isStanding(), false);
  engine.filteredTrend(); // tik — wyjście
  for (let i = 0; i < 10; i++) {
    clock.advance(2_000);
    engine.noteMapMove();
    tracker.noteMove();
  }
  engine.setLevel(4); // pierwszy wzrost po wznowieniu — pomiar zgadza się z założeniem
  assert.equal(engine.filteredTrend(), "rising");
});

test("wznowienie 1.0.21: sufit 9/9 zamyka założenie — bez kierunku", () => {
  const { clock, tracker, engine } = setupResume();
  engine.setLevel(9);
  const step = () => {
    clock.advance(670);
    engine.noteMapMove();
    tracker.noteMove();
  };
  for (let i = 0; i < 10; i++) step();
  clock.advance(30_000); // postój
  engine.filteredTrend(); // tik — kotwica postoju
  clock.advance(30_000);
  clock.advance(20_000); // postój łącznie ~80 s — z 9/9 jedyny możliwy kierunek to spadek
  step();
  step(); // wznowienie
  assert.equal(tracker.isStanding(), false);
  engine.filteredTrend(); // tik — wyjście
  for (let i = 0; i < 10; i++) {
    clock.advance(2_000);
    engine.noteMapMove();
    tracker.noteMove();
  }
  assert.equal(engine.filteredTrend(), "stable"); // sufit: założenie zamknięte
});
