import type { Clock } from "./clock.js";
import { AlphaBetaFilter } from "./levelFilter.js";

export type WorkMode = "motion" | "stationary";
export type Trend = "rising" | "falling" | "stable";

// Ustawienie okna uśredniania: stała liczba milisekund albo "auto".
export type WindowSetting = number | "auto";

// Automatyczne okno: 4 x mediana odstępów między kolejnymi zmianami
// poziomu z ostatnich 120 s, zaciśnięta do [podłoga, 120 s]. Brak pary
// zdarzeń w horyzoncie -> podłoga (zachowanie jak przy braku danych).
const AUTO_LOOKBACK_MS = 120_000;
const AUTO_K = 4;
const AUTO_MAX_MS = 120_000;
const AUTO_SMOOTH_FLOOR_MS = 45_000;
const AUTO_RECOVERY_FLOOR_MS = 60_000;

export interface EngineStats {
  moves: number;
  blockedMoves: number;
  levelChanges: number;
  maxLevel: number;
  blocks9: number;
  fullRecoveries: number;
  sessionMs: number;
  timeOnLevelMs: number[];
  motionMs: number;
  stationaryMs: number;
}

interface LevelEvent {
  t: number;
  level: number;
  // ruchy, które miały miejsce między poprzednim zdarzeniem a tym
  moves: number;
}

function median(sortedAsc: readonly number[]): number {
  const n = sortedAsc.length;
  if (n % 2 === 1) return sortedAsc[(n - 1) / 2];
  return (sortedAsc[n / 2 - 1] + sortedAsc[n / 2]) / 2;
}

// Rdzeń silnika: czysty, deterministyczny, ze wstrzykiwalnym zegarem.
// Mierzy i wygładza — nie modeluje mechaniki gry.
export class FatigueEngine {
  private readonly clock: Clock;
  private readonly getHistMs: () => number;
  private readonly getSmoothMs: () => WindowSetting;
  private readonly getRecoveryMs: () => WindowSetting;

  private curLevel = 0;
  private hasLevel = false;
  // Poziom zmęczenia z początku bieżącego odcinka ruchu — punkt
  // odniesienia trendu w trybie ruchowym (pierwszy krok po przerwie
  // >= histMs albo pierwszy krok w ogóle).
  private burstStartLevel: number | null = null;

  get level(): number {
    return this.curLevel;
  }

  private history: LevelEvent[] = [];
  private motionSamples: { levels: number; moves: number }[] = [];
  private filter = new AlphaBetaFilter();

  private levelChanges = 0;
  private maxLevel = 0;
  private blocks9 = 0;
  private fullRecoveries = 0;
  private moves = 0;
  private blockedMoves = 0;
  private movesSinceSet = 0;

  private timeOnLevelMs: number[] = new Array(10).fill(0);
  private motionMs = 0;
  private stationaryMs = 0;
  private sessionMs = 0;

  private lastMoveMs: number | null = null;
  private lastTickMs: number;

  constructor(opts: {
    clock: Clock;
    histMs: number | (() => number);
    smoothMs: WindowSetting | (() => WindowSetting);
    // Osobne, zwykle dłuższe okno pomiaru tempa regeneracji; brak =
    // zgodność wsteczna (to samo okno co wygładzanie).
    recoveryMs?: WindowSetting | (() => WindowSetting);
  }) {
    this.clock = opts.clock;
    const histMs = opts.histMs;
    const smoothMs = opts.smoothMs;
    this.getHistMs = typeof histMs === "function" ? histMs : () => histMs as number;
    this.getSmoothMs = typeof smoothMs === "function" ? smoothMs : () => smoothMs;
    this.getRecoveryMs =
      opts.recoveryMs === undefined
        ? this.getSmoothMs
        : typeof opts.recoveryMs === "function"
          ? opts.recoveryMs
          : () => opts.recoveryMs as WindowSetting;
    this.lastTickMs = opts.clock.now();
  }

  // Mediana odstępów między kolejnymi zdarzeniami poziomu, liczona po
  // parach, których KONIEC (b.t) mieści się w horyzoncie 120 s. Bez
  // takiej pary -> null.
  private gapMedianMs(now: number): number | null {
    const gaps: number[] = [];
    for (let i = 1; i < this.history.length; i++) {
      if (now - this.history[i].t > AUTO_LOOKBACK_MS) continue;
      gaps.push(this.history[i].t - this.history[i - 1].t);
    }
    if (gaps.length === 0) return null;
    return median([...gaps].sort((x, y) => x - y));
  }

  // Rzeczywista długość okna: liczba bez zmian, "auto" -> 4 x mediana
  // odstępów zaciśnięta do [podłoga, 120 s].
  private effectiveWindowMs(raw: WindowSetting, floorMs: number): number {
    if (raw !== "auto") return raw;
    const gap = this.gapMedianMs(this.clock.now());
    if (gap === null) return floorMs;
    return Math.min(AUTO_MAX_MS, Math.max(floorMs, AUTO_K * gap));
  }

  private effSmoothMs(): number {
    return this.effectiveWindowMs(this.getSmoothMs(), AUTO_SMOOTH_FLOOR_MS);
  }

  private effRecoveryMs(): number {
    return this.effectiveWindowMs(this.getRecoveryMs(), AUTO_RECOVERY_FLOOR_MS);
  }

  // Akumulacja czasu od ostatniego ticku: histogram poziomów, sesja,
  // rozdział ruch/bezruch według histerezy.
  private settle(): void {
    const now = this.clock.now();
    const dt = now - this.lastTickMs;
    if (dt <= 0) return;
    if (this.hasLevel) this.timeOnLevelMs[this.curLevel] += dt;
    this.sessionMs += dt;
    if (this.lastMoveMs !== null) {
      const motionEnd = Math.min(now, this.lastMoveMs + this.getHistMs());
      const motionPart = Math.max(0, motionEnd - this.lastTickMs);
      this.motionMs += motionPart;
      this.stationaryMs += dt - motionPart;
    } else {
      this.stationaryMs += dt;
    }
    this.lastTickMs = now;
  }

  setLevel(raw: number): void {
    this.settle();
    const lvl = Math.min(9, Math.max(0, Math.round(raw)));
    this.filter.update(lvl, this.clock.now());
    if (!this.hasLevel) {
      this.curLevel = lvl;
      this.hasLevel = true;
      this.maxLevel = lvl;
      this.history.push({ t: this.clock.now(), level: lvl, moves: 0 });
      this.movesSinceSet = 0;
      return;
    }
    if (lvl === this.curLevel) return;
    const prev = this.curLevel;
    this.levelChanges++;
    this.curLevel = lvl;
    if (lvl > this.maxLevel) this.maxLevel = lvl;
    if (lvl === 9) this.blocks9++;
    if (lvl === 0 && prev > 0) this.fullRecoveries++;
    const delta = lvl - prev;
    if (delta > 0 && this.movesSinceSet > 0) {
      this.motionSamples.push({ levels: delta, moves: this.movesSinceSet });
    }
    this.history.push({ t: this.clock.now(), level: lvl, moves: this.movesSinceSet });
    this.movesSinceSet = 0;
    // zdarzenia starsze niż dowolne używane okno nie wpłyną już na
    // wyniki; 120 s to horyzont mediany odstępów dla okna "auto"
    const cutoff = this.clock.now() - Math.max(AUTO_LOOKBACK_MS, this.effSmoothMs(), this.effRecoveryMs());
    while (this.history.length > 2 && this.history[0].t < cutoff) {
      this.history.shift();
    }
  }

  noteMapMove(): void {
    this.settle();
    const now = this.clock.now();
    // nowy odcinek ruchu: pierwszy krok po przerwie >= histMs (albo
    // pierwszy krok w ogóle) — punkt odniesienia trendu w ruchu
    if (this.lastMoveMs === null || now - this.lastMoveMs >= this.getHistMs()) {
      this.burstStartLevel = this.hasLevel ? this.curLevel : null;
    }
    this.moves++;
    this.movesSinceSet++;
    this.lastMoveMs = now;
  }

  noteBlockedMove(): void {
    this.settle();
    this.blockedMoves++;
  }

  workMode(): WorkMode {
    this.settle();
    if (this.lastMoveMs === null) return "stationary";
    return this.clock.now() - this.lastMoveMs < this.getHistMs() ? "motion" : "stationary";
  }

  // Kierunek z filtra alfa-beta: łapie prawdziwą zmianę po 1 przejściu
  // (zamiast czekać na wypełnienie okna) i mniej drga niż reguła
  // pierwszy/ostatni. Dno i sufit skali stabilne jak w trend().
  filteredTrend(): Trend {
    this.settle();
    if (!this.hasLevel) return "stable";
    if (this.curLevel <= 0 || this.curLevel >= 9) return "stable";
    const eps = 1 / 45_000; // wolniej niż 1 poziom na 45 s = stabilny
    const rate = this.filter.ratePerMs();
    if (rate > eps) return "rising";
    if (rate < -eps) return "falling";
    return "stable";
  }

  trend(): Trend {
    this.settle();
    // Dno i sufit skali zamykają kierunek: niżej niż 0 i wyżej niż 9
    // się nie da, więc spadek przy zerze czy wzrost przy dziewiątce
    // to kierunek stabilny (wskaźnik znika przy pełnym wypoczęciu).
    if (this.hasLevel && (this.curLevel <= 0 || this.curLevel >= 9)) return "stable";
    // W ruchu trend liczy się od początku bieżącego odcinka ruchu —
    // surowe okno czasowe sięgałoby jeszcze do odpoczynku sprzed biegu
    // i zgłaszało fałszywy kierunek.
    if (this.workMode() === "motion" && this.burstStartLevel !== null && this.hasLevel) {
      if (this.curLevel > this.burstStartLevel) return "rising";
      if (this.curLevel < this.burstStartLevel) return "falling";
      return "stable";
    }
    const now = this.clock.now();
    const inWindow = this.history.filter((h) => now - h.t <= this.effSmoothMs());
    if (inWindow.length < 2) return "stable";
    const first = inWindow[0].level;
    const last = inWindow[inWindow.length - 1].level;
    if (last > first) return "rising";
    if (last < first) return "falling";
    return "stable";
  }

  // Zmierzone sekundy na poziom spadku (bezruchowe spadki, osobne okno
  // pomiaru — zwykle dłuższe niż okno wygładzania, bo spadki są rzadsze).
  recoverySecondsPerLevel(): number | null {
    this.settle();
    const intervals: number[] = [];
    const now = this.clock.now();
    const window = this.effRecoveryMs();
    for (let i = 1; i < this.history.length; i++) {
      const a = this.history[i - 1];
      const b = this.history[i];
      if (now - b.t > window) continue;
      if (b.moves !== 0) continue;
      const drop = a.level - b.level;
      if (drop <= 0) continue;
      intervals.push((b.t - a.t) / drop);
    }
    if (intervals.length === 0) return null;
    return median([...intervals].sort((x, y) => x - y));
  }

  // Zmierzone sekundy na poziom wzrostu bez ruchu (okno wygładzania).
  risingSecondsPerLevel(): number | null {
    this.settle();
    const intervals: number[] = [];
    const now = this.clock.now();
    for (let i = 1; i < this.history.length; i++) {
      const a = this.history[i - 1];
      const b = this.history[i];
      if (now - b.t > this.effSmoothMs()) continue;
      if (b.moves !== 0) continue;
      const rise = b.level - a.level;
      if (rise <= 0) continue;
      intervals.push((b.t - a.t) / rise);
    }
    if (intervals.length === 0) return null;
    return median([...intervals].sort((x, y) => x - y));
  }

  // Zmierzone poziomy na lokację z ruchów (suma przyrostów / suma ruchów).
  motionLevelsPerLocation(): number | null {
    if (this.motionSamples.length === 0) return null;
    let levels = 0;
    let moves = 0;
    for (const s of this.motionSamples) {
      levels += s.levels;
      moves += s.moves;
    }
    if (moves === 0) return null;
    return levels / moves;
  }

  stats(): EngineStats {
    this.settle();
    return {
      moves: this.moves,
      blockedMoves: this.blockedMoves,
      levelChanges: this.levelChanges,
      maxLevel: this.maxLevel,
      blocks9: this.blocks9,
      fullRecoveries: this.fullRecoveries,
      sessionMs: this.sessionMs,
      timeOnLevelMs: [...this.timeOnLevelMs],
      motionMs: this.motionMs,
      stationaryMs: this.stationaryMs,
    };
  }

  reset(): void {
    this.curLevel = 0;
    this.hasLevel = false;
    this.burstStartLevel = null;
    this.history = [];
    this.motionSamples = [];
    this.levelChanges = 0;
    this.maxLevel = 0;
    this.blocks9 = 0;
    this.fullRecoveries = 0;
    this.moves = 0;
    this.blockedMoves = 0;
    this.movesSinceSet = 0;
    this.timeOnLevelMs = new Array(10).fill(0);
    this.motionMs = 0;
    this.stationaryMs = 0;
    this.sessionMs = 0;
    this.lastMoveMs = null;
    this.lastTickMs = this.clock.now();
    this.filter.reset();
  }
}
